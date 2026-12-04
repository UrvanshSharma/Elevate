const { projectKey } = require('../client/js/projects');

const projectsHeading = /^(?:(?:selected|technical|academic|personal|featured|key|major)\s+)?projects?\s*:?\s*$/i;
const sectionTitle = /^(?:(?:technical|professional|relevant|academic|work|leadership|research|volunteer|extracurricular)\s+)*(?:skills|technologies|experiences?|education|qualifications|certificates?|certifications?|achievements|awards|activities|internships?|employment|courses|coursework|publications|interests|hobbies|languages|summary|profile|positions of responsibility|references|personal details|contact(?: information)?|volunteering)$/i;
const bullet = /^(?:[•●▪◦‣∙\uf0b7]\s*|[-*–]\s+|\d+[.)]\s+)/u;

// The model identifies headings and metadata. All displayed points are copied from
// the text between headings, including wrapped lines belonging to the same bullet.
function readProjectSections(text, hints = []) {
  const metadata = new Map(hints.filter(p => typeof p?.name === 'string').map(p => [projectKey(p.name), p]));
  const lines = text.replace(/([^\s])([•▪\uf0b7])/gu, '$1\n$2')
    .replace(/[^\S\n]+([•▪\uf0b7])/gu, '\n$1').split(/\r?\n/).map(line => line.trim());
  const projects = [];
  let inSection = false;
  let current;
  let continuation = false;
  let inBullet = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) {
      continuation = false;
      continue;
    }
    const heading = line.split(':', 1)[0].split(/\s+(?:&|and)\s+/i);
    const projectTechnologies = current && /^technologies\s*:/i.test(line);
    if (projectsHeading.test(line) || (!projectTechnologies && heading.every(part => sectionTitle.test(part.trim())))) {
      inSection = projectsHeading.test(line);
      current = null;
      continue;
    }
    const explicit = line.match(/^projects?\s*:\s*(.+)$/i);
    let header = explicit?.[1] || line;
    const [title, technologies] = header.split(/\s*[|│]\s*/);
    const status = title.match(/(?:\s*[(](in progress|active|completed)[)]|\s+·\s+(active|completed))$/i);
    const name = title.slice(0, status?.index ?? title.length).trim();
    const hint = metadata.get(projectKey(name));
    const marker = line.match(bullet);
    const field = line.match(/^(description|technologies|tech stack|stack|status)\s*:\s*(.*)$/i);
    const looksLikeTitle = !field && !marker && name.length <= 160 && !/[.!?;:]$/.test(name);
    const previous = current?.points.at(-1);
    const beforeBullets = (!continuation || /[.!?]$/.test(previous || '')) &&
      /^\p{Lu}/u.test(name) && bullet.test(lines[i + 1] || '');
    if (!field && !marker && (explicit || hint || (inSection && looksLikeTitle && (!current || technologies !== undefined || beforeBullets)))) {
      // A long inline technology list can wrap before the date column in a PDF.
      const next = lines[i + 1] || '';
      if (technologies !== undefined && header.split(/[|│]/).length === 2 && next && !bullet.test(next) &&
          (/[|│]/.test(next) || /,$/.test(header)) && !metadata.has(projectKey(next.split(/[|│]/)[0]))) {
        header += ' ' + next;
        i++;
      }
      const stack = Array.isArray(hint?.stack) && hint.stack.length ? hint.stack : (header.split(/[|│]/)[1] || '').split(',');
      const printedStatus = status ? (/completed/i.test(status[0]) ? 'Completed' : 'Active') : '';
      current = { name, stack: stack.filter(t => typeof t === 'string').map(t => t.trim()).filter(Boolean),
        status: printedStatus || (typeof hint?.status === 'string' ? hint.status : ''), points: [] };
      projects.push(current);
      continuation = inBullet = false;
      continue;
    }
    if (!current) continue;
    if (field && field[1].toLowerCase() !== 'description') {
      if (field[1].toLowerCase() === 'status') current.status = field[2];
      else current.stack = field[2].split(/[,;]/).map(t => t.trim()).filter(Boolean);
      continuation = inBullet = false;
      continue;
    }
    const value = (field ? field[2] : line.slice(marker?.[0].length || 0)).trim();
    if (!value) {
      if (marker) {
        current.points.push('');
        continuation = inBullet = true;
      }
      continue;
    }
    const last = current.points.length - 1;
    if (!field && !marker && last >= 0 && continuation && (inBullet || !/[.!?]$/.test(current.points[last]))) {
      current.points[last] = (current.points[last] + ' ' + value).trimStart();
    } else {
      current.points.push(value);
      inBullet = Boolean(marker);
    }
    continuation = true;
  }
  return projects;
}

module.exports = { readProjectSections };
