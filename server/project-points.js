const { projectKey } = require('../client/js/projects');

const projectsHeading = /^(?:(?:selected|technical|academic|personal|featured|key|major)\s+)?projects?\s*:?\s*$/i;
const sectionTitle = /^(?:(?:technical|professional|relevant|academic|work|leadership|research|volunteer|extracurricular)\s+)*(?:skills|technologies|experiences?|education|qualifications|certificates?|certifications?|achievements|awards|activities|internships?|employment|courses|coursework|publications|interests|hobbies|languages|summary|profile|positions of responsibility|references|personal details|contact(?: information)?|volunteering)$/i;
const bullet = /^(?:[•●▪◦‣∙\uf0b7]\s*|[-*–]\s+|\d+[.)]\s+)/u;

const columnBreak = /[|│]/;
const sentenceEnd = /[.!?]$/;
const detailLabel = /^(description|technologies|tech stack|stack|status)\s*:\s*(.*)$/i;

function readProjectHeading(line, nextLine, knownProjects, canInferTitle) {
  const label = line.match(/^projects?\s*:\s*(.+)$/i);
  const header = label?.[1] || line;
  const columns = header.split(columnBreak);
  const title = columns[0].trim();
  const statusLabel = title.match(/(?:\s*\((in progress|active|completed)\)|\s+·\s+(active|completed))$/i);
  const name = title.slice(0, statusLabel?.index ?? title.length).trim();
  const hint = knownProjects.get(projectKey(name));
  if (!label && !hint && (!canInferTitle || name.length > 160 || /[.!?;:]$/.test(name))) return null;

  // Some PDFs wrap the technology list onto the next line before the date column.
  const continuesOnNextLine = columns.length === 2 && Boolean(nextLine) && !bullet.test(nextLine) &&
    (columnBreak.test(nextLine) || header.endsWith(',')) && !knownProjects.has(projectKey(nextLine.split(columnBreak)[0]));
  const fullHeader = continuesOnNextLine ? header + ' ' + nextLine : header;
  const printedStack = (fullHeader.split(columnBreak)[1] || '').split(',');
  const stack = [...new Set([...printedStack, ...(Array.isArray(hint?.stack) ? hint.stack : [])]
    .filter(tag => typeof tag === 'string').map(tag => tag.trim()).filter(Boolean))];
  let status = typeof hint?.status === 'string' ? hint.status : '';
  if (statusLabel) status = /completed/i.test(statusLabel[0]) ? 'Completed' : 'Active';

  return {
    project: { name, stack, status, points: [] },
    continuesOnNextLine
  };
}

// Return the kind of point just read so a wrapped line can continue it.
function addProjectLine(project, line, marker, field, previousKind) {
  const label = field?.[1].toLowerCase();
  if (label && label !== 'description') {
    if (label === 'status') project.status = field[2];
    else project.stack = field[2].split(/[,;]/).map(tag => tag.trim()).filter(Boolean);
    return null;
  }

  const text = (field ? field[2] : line.slice(marker?.[0].length || 0)).trim();
  if (!text && !marker) return previousKind;
  const points = project.points;
  if (!field && !marker && previousKind && (previousKind === 'bullet' || !sentenceEnd.test(points.at(-1)))) {
    points[points.length - 1] = (points.at(-1) + ' ' + text).trimStart();
    return previousKind;
  }
  points.push(text);
  return marker ? 'bullet' : 'paragraph';
}

/**
 * Parse project headings, tech stacks, statuses, and bullet points from extracted resume text.
 * @param {string} text
 * @param {Array<object>} [hints=[]]
 * @returns {Array<{name: string, stack: string[], status: string, points: string[]}>}
 */
function readProjectSections(text, hints = []) {
  const knownProjects = new Map();
  for (const hint of hints) {
    if (typeof hint?.name === 'string') knownProjects.set(projectKey(hint.name), hint);
  }
  const lines = text.replace(/([^\s])([•▪\uf0b7])/gu, '$1\n$2')
    .replace(/[^\S\n]+([•▪\uf0b7])/gu, '\n$1').split(/\r?\n/).map(line => line.trim());
  const projects = [];
  let inProjects = false;
  let project;
  let previousKind = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) {
      previousKind = null;
      continue;
    }
    const isProjectsHeading = projectsHeading.test(line);
    const sectionNames = line.split(':', 1)[0].split(/\s+(?:&|and)\s+/i);
    const technologyField = project && /^technologies\s*:/i.test(line);
    if (isProjectsHeading || (!technologyField && sectionNames.every(name => sectionTitle.test(name.trim())))) {
      inProjects = isProjectsHeading;
      project = null;
      previousKind = null;
      continue;
    }

    const marker = line.match(bullet);
    const field = line.match(detailLabel);
    if (!marker && !field) {
      const nextLine = lines[i + 1] || '';
      const betweenPoints = !previousKind || sentenceEnd.test(project?.points.at(-1) || '');
      const titleBeforeBullets = betweenPoints && /^\p{Lu}/u.test(line) && bullet.test(nextLine);
      const canInferTitle = inProjects && (!project || columnBreak.test(line) || titleBeforeBullets);
      const heading = readProjectHeading(line, nextLine, knownProjects, canInferTitle);
      if (heading) {
        project = heading.project;
        projects.push(project);
        previousKind = null;
        if (heading.continuesOnNextLine) i++;
        continue;
      }
    }
    if (project) previousKind = addProjectLine(project, line, marker, field, previousKind);
  }
  return projects;
}

module.exports = { readProjectSections, sectionTitle, projectsHeading, bullet };
