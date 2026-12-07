const router = require('express').Router();
const { User, Resume } = require('../models');
const { isDbConnected } = require('../db');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { upload, readUpload, extractTextFromBuffer, extractResumeData } = require('../resume-parser');
const { getAccountApiKey } = require('../gemini');
const { findResumeDocument } = require('../storage/resumes');

router.post('/resume/parse', optionalAuth, upload.single('resume'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No resume file uploaded.' });
  if (req.user && !isDbConnected()) return res.status(503).json({ error: 'Resume storage is unavailable.' });
  const { record, reference, parsed } = await readUpload(req.file, req.user ? await getAccountApiKey(req.user.id) : '', req.user?.id);
  if (!req.user) {
    if (!record.extractedText.trim()) return res.status(422).json({ error: 'Text extraction requires a text-based PDF or TXT file.' });
    return res.json({ ...parsed, resumeId: null });
  }
  await record.save();
  const user = await User.addProfileProjects(req.user.id, parsed.projects, {
    $set: { activeResume: record._id, resumeName: record.filename },
    $push: { resumes: { $each: [reference], $position: 0 } },
    $addToSet: { skills: { $each: parsed.skills } }
  }, parsed.certifications);
  if (!user) {
    await Resume.deleteOne({ _id: record._id, userId: req.user.id });
    return res.status(401).json({ error: 'Please sign in again.' });
  }
  return res.json({ ...parsed, resumeId: record._id, user: user.toSafeObject() });
});

// Re-parse saved resume
router.post('/resume/reparse', requireAuth, async (req, res) => {
  try {
    const resume = await findResumeDocument(req.user.id, req.body?.filename);
    if (!resume) return res.status(404).json({ error: 'No matching resume in your account.' });
    const text = resume.extractedText?.trim() || (resume.fileData?.length
      ? await extractTextFromBuffer(resume.fileData, resume.filename, resume.mimeType) : '');
    if (!text.trim()) return res.status(422).json({ error: 'Text extraction requires a text-based PDF or TXT file.' });
    const result = await extractResumeData(text, resume.filename, await getAccountApiKey(req.user.id));
    const user = await User.addProfileProjects(req.user.id, result.projects, {
      $addToSet: { skills: { $each: result.skills } }
    }, result.certifications);
    if (!user) return res.status(401).json({ error: 'Please sign in again.' });
    resume.set({ extractedText: text, skills: result.skills, projects: result.projects, certifications: result.certifications });
    await resume.save();
    return res.json({ ...result, user: user.toSafeObject() });
  } catch (error) {
    return res.status(500).json({ error: 'Could not analyze your résumé. Please try again.' });
  }
});

// Download resume file
router.get('/resume/download', requireAuth, async (req, res) => {
  try {
    const resume = await findResumeDocument(req.user.id, req.query.filename);
    if (!resume?.fileData?.length) return res.status(404).json({ error: 'Resume file not found.' });
    const downloadName = resume.originalName || resume.filename || 'resume.pdf';
    res.attachment(downloadName).type(resume.mimeType || 'application/octet-stream');
    return res.send(resume.fileData);
  } catch (err) {
    return res.status(500).json({ error: 'Could not download your résumé. Please try again.' });
  }
});

module.exports = router;
