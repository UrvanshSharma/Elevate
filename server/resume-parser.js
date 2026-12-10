const multer = require('multer');
const { Resume } = require('./models');
const pdfParse = require('pdf-parse');
const { generateJson } = require('./gemini');
const { mergeProjects } = require('../client/js/projects');
const { readProjectSections, projectsHeading, sectionTitle, bullet } = require('./project-points');
const { readCertificates, mergeCertificates } = require('./certificates');

const upload = multer({ storage: multer.memoryStorage(), defParamCharset: 'utf8', limits: { fileSize: 10 * 1024 * 1024 } });

// Extract plain text from PDF or TXT buffer
async function extractTextFromBuffer(buffer, filename = '', mimetype = '') {
  if (/\.pdf$/i.test(filename) || mimetype === 'application/pdf') {
    try { return (await pdfParse(buffer)).text || ''; } catch { return ''; }
  }
  if (/\.txt$/i.test(filename) || mimetype.startsWith('text/')) return buffer.toString('utf8');
  return '';
}

function readSkillsSection(text) {
  const skills = [];
  let inSkills = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(bullet, '');
    if (!line) continue;
    const colon = line.indexOf(':');
    const label = (colon < 0 ? line : line.slice(0, colon)).trim();
    if (/^(?:(?:technical|professional|core|key|relevant)\s+)?skills$/i.test(label)) {
      inSkills = true;
    } else if (projectsHeading.test(label) || (!/^(?:languages|technologies)$/i.test(label) &&
        label.split(/\s+(?:&|and)\s+/i).every(part => sectionTitle.test(part) || projectsHeading.test(part)))) {
      inSkills = false;
    }
    if (!inSkills || (colon < 0 && /skills$/i.test(label))) continue;
    const values = line.slice(colon + 1).split(/[,;|•▪\uf0b7]/u);
    skills.push(...values.map(value => value.trim()).filter(Boolean));
  }
  return skills;
}

// Read printed skills first. Gemini and project stacks can add skills elsewhere in the résumé.
async function extractResumeData(resumeText, originalName, apiKey) {
  const prompt = `You are an AI resume parser for a student placement portal.
Analyze this resume text and return ONLY a valid JSON object with:
1. "skills": Array of technical skills (e.g. ["JavaScript", "Python", "React", "Node.js", "MongoDB"]).
2. "projects": Array of project objects with:
   - "name": Exact project heading as printed, excluding a trailing technology list or dates
   - "stack": Array of technologies used
   - "status": "Completed" or "Active"
3. "certifications": Array of credential objects with:
   - "title": Exact course or certification title as printed, including prefixes such as "Microsoft Certified:"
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
    catch { warning = 'Please review the skills, projects, and certifications extracted from your résumé.'; }
  }
  const knownSkills = ['JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'HTML5', 'CSS3',
    'Bootstrap 5', 'React', 'Node.js', 'Express', 'MongoDB', 'SQL', 'Git', 'Docker', 'AWS',
    'Azure', 'REST APIs', 'Machine Learning', 'Deep Learning'];
  const strings = values => Array.isArray(values) ? values.filter(value => typeof value === 'string' && value.trim()) : [];
  const aiSkills = strings(extracted.skills);
  const keywords = knownSkills.filter(skill => {
    const literal = skill.replace(/[.+]/g, '\\$&');
    return new RegExp('(?<![\\w+#])' + literal + '(?![\\w+#])', 'i').test(resumeText);
  });
  const projects = readProjectSections(resumeText, Array.isArray(extracted.projects) ? extracted.projects : []);
  const skills = [];
  const seen = new Set();
  const listed = [...readSkillsSection(resumeText), ...projects.flatMap(project => project.stack), ...aiSkills];
  for (const value of [...listed, ...keywords]) {
    const skill = value.trim();
    const key = skill.toLowerCase().replace(/^express\.js$/, 'express');
    if (key && !seen.has(key)) {
      seen.add(key);
      skills.push(skill);
    }
  }
  const certifications = mergeCertificates(readCertificates(resumeText), extracted.certifications);
  return { status: 'ok', filename: originalName, skills, projects: mergeProjects(projects), certifications, ...(warning && { warning }) };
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
