const { User, Resume } = require('../models');
const { isDbConnected } = require('../db');
const { extractTextFromBuffer } = require('../resume-parser');
const { readProjectSections } = require('../project-points');
const { mergeProjects, projectKey } = require('../../client/js/projects');

const newestFirst = { createdAt: -1, _id: -1 };

async function findResumeDocument(userId, filename) {
  if (!isDbConnected() || !userId) return null;
  if (filename) {
    if (typeof filename !== 'string') return null;
    return Resume.findOne({ userId, filename }).sort(newestFirst);
  }

  const owner = await User.findById(userId).select('activeResume resumeName').lean();
  if (owner?.activeResume) {
    const active = await Resume.findOne({ _id: owner.activeResume, userId });
    if (active) return active;
  }
  // Older profiles identify the active file by name or a flag on the upload.
  if (owner?.resumeName) {
    const named = await Resume.findOne({ userId, filename: owner.resumeName }).sort(newestFirst);
    if (named) return named;
  }
  return Resume.findOne({ userId, isCurrent: true }).sort(newestFirst);
}

// Recover points for older uploads from their saved text on the first profile refresh.
async function restoreProjectPoints(user) {
  const existing = mergeProjects(user.projects.toObject());
  const missingProjectNames = new Set(existing.filter(p => p.points === undefined).map(p => projectKey(p.name)));
  if (!missingProjectNames.size || !(user.activeResume || user.resumeName || user.resumes.length)) return user;
  const recoveredProjects = [];
  const uploads = Resume.find({ userId: user._id, projects: { $elemMatch: { points: { $exists: false } } } })
    .select('extractedText projects.name').sort(newestFirst).lean().cursor();
  for await (const upload of uploads) {
    let text = upload.extractedText;
    if (!text?.trim()) {
      const file = await Resume.findOne({ _id: upload._id, userId: user._id }).select('fileData filename mimeType');
      if (file?.fileData) text = await extractTextFromBuffer(file.fileData, file.filename, file.mimeType);
    }
    for (const { name, points } of readProjectSections(text || '', upload.projects)) {
      if (points.some(Boolean) && missingProjectNames.delete(projectKey(name))) {
        recoveredProjects.push({ name, points });
      }
    }
    if (!missingProjectNames.size) break;
  }
  if (!recoveredProjects.length) return user;
  // A concurrent upload may have supplied newer points since we read the profile.
  const updated = await User.findOneAndUpdate({ _id: user._id, __v: user.__v ?? null }, {
    $set: { projects: mergeProjects([...existing, ...recoveredProjects]) }, $inc: { __v: 1 }
  }, { returnDocument: 'after' });
  return updated || await User.findById(user._id);
}

module.exports = { findResumeDocument, restoreProjectPoints };
