const multer = require('multer');
const { Resume } = require('./models');
const pdfParse = require('pdf-parse');
const { generateJson, geminiFailureMessage } = require('./gemini');
const { mergeProjects } = require('../client/js/projects');
const { readProjectSections } = require('./project-points');

const upload = multer({ storage: multer.memoryStorage(), defParamCharset: 'utf8', limits: { fileSize: 10 * 1024 * 1024 } });

// Extract plain text from PDF or TXT buffer
async function extractTextFromBuffer(buffer, filename = '', mimetype = '') {
  if (/\.pdf$/i.test(filename) || mimetype === 'application/pdf') {
    try { return (await pdfParse(buffer)).text || ''; } catch { return ''; }
  }
  if (/\.txt$/i.test(filename) || mimetype.startsWith('text/')) return buffer.toString('utf8');
  return '';
}

// Parse skills, projects, and certifications using Gemini AI (with keyword fallback)
async function extractResumeData(resumeText, originalName, apiKey) {
  const prompt = `You are an AI resume parser for a student placement portal.
Analyze this resume text and return ONLY a valid JSON object with:
1. "skills": Array of technical skills (e.g. ["JavaScript", "Python", "React", "Node.js", "MongoDB"]).
2. "projects": Array of project objects with:
   - "name": Exact project heading as printed, excluding a trailing technology list or dates
   - "stack": Array of technologies used
   - "status": "Completed" or "Active"
3. "certifications": Array of credential objects with:
   - "title": Course or certification name
   - "issuer": Platform or organization (e.g. "Microsoft", "Coursera", "Forage", "freeCodeCamp")
   - "tag": Domain tag (e.g. "Cloud", "AI/ML", "Web Dev", "Data Analytics")
   - "issueDate": Issue date as written, if given

Include only information supported by the résumé. Leave missing fields empty. Return JSON.
Resume Text:
${resumeText.slice(0, 10000)}`;


  let extracted = {};
  let warning;
  if (apiKey && resumeText.trim()) {
    try { extracted = await generateJson(prompt, apiKey) || {}; }
    catch (error) { warning = geminiFailureMessage(error) + ' Used local extraction.'; }
  }
  const knownSkills = ['JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'HTML5', 'CSS3',
    'Bootstrap 5', 'React', 'Node.js', 'Express', 'MongoDB', 'SQL', 'Git', 'Docker', 'AWS',
    'Azure', 'REST APIs', 'Machine Learning', 'Deep Learning'];
  const strings = values => Array.isArray(values) ? values.filter(value => typeof value === 'string' && value.trim()) : [];
  const aiSkills = strings(extracted.skills);
  const skills = aiSkills.length ? aiSkills : knownSkills.filter(skill => {
    const literal = skill.replace(/[.+]/g, '\\$&');
    return new RegExp('(?<![\\w+#])' + literal + '(?![\\w+#])', 'i').test(resumeText);
  });
  const projects = readProjectSections(resumeText, Array.isArray(extracted.projects) ? extracted.projects : []);
  const certifications = (Array.isArray(extracted.certifications) ? extracted.certifications : [])
    .filter(c => typeof (c?.title || c?.name) === 'string')
    .map(c => ({ title: c.title || c.name, issuer: c.issuer || '', tag: c.tag || '', issueDate: c.issueDate || '' }));
  if (!certifications.length) certifications.push(...readCertificates(resumeText));
  return { status: 'ok', filename: originalName, skills, projects: mergeProjects(projects), certifications, ...(warning && { warning }) };
}

function readCertificates(text) {
  const heading = /^(certificates?|certifications?)$/i;
  const fields = { issuer: 'issuer', 'issued by': 'issuer', domain: 'tag', tag: 'tag', 'issue date': 'issueDate' };
  const entries = [];
  let entry;
  for (const line of text.split(/\r?\n/)) {
    const match = line.trim().match(/^([^:]+):\s*(.+)$/);
    if (!match) { entry = null; continue; }
    const label = match[1].trim().toLowerCase();
    const value = match[2].trim();
    if (heading.test(label)) {
      entry = { title: value, issuer: '', tag: '', issueDate: '' };
      entries.push(entry);
    } else if (entry && Object.hasOwn(fields, label)) {
      const field = fields[label];
      entry[field] = value;
    } else {
      entry = null;
    }
  }
  return entries;
}

async function readUpload(file, apiKey, userId) {
  const filename = file.originalname || 'resume.pdf';
  const text = await extractTextFromBuffer(file.buffer, filename, file.mimetype);
  const parsed = await extractResumeData(text, filename, apiKey);
  const record = new Resume({
    userId, filename, originalName: filename, mimeType: file.mimetype, size: file.size,
    fileData: file.buffer, extractedText: text, skills: parsed.skills, projects: parsed.projects,
    certifications: parsed.certifications
  });
  const reference = { title: 'Resume - ' + filename, detail: 'Uploaded résumé', status: 'Saved', filename, resumeId: record._id };
  return { record, reference, parsed };
}

module.exports = { upload, extractTextFromBuffer, extractResumeData, readUpload };
