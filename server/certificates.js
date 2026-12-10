const { sectionTitle, projectsHeading, bullet } = require('./project-points');

const section = /^(?:(?:professional|technical|relevant|industry)\s+)?(?:certifications?|certificates?|credentials?)(?:\s*(?:&|and)\s*(?:courses|training|licenses|achievements))?$|^(?:courses|training|licenses|licences|achievements)\s*(?:&|and)\s*(?:certifications?|certificates?)$/i;
const fields = { issuer: 'issuer', 'issued by': 'issuer', domain: 'tag', tag: 'tag', 'issue date': 'issueDate' };

/**
 * Extract certificate entries from raw resume text.
 * @param {string} text
 * @returns {Array<{title: string, issuer: string, tag: string, issueDate: string}>}
 */
function readCertificates(text) {
  const entries = [];
  let inSection = false;
  let entry;
  let inBullet = false;
  // A PDF can place several bullet items on a single extracted line.
  const lines = text.replace(/[•●▪◦‣∙\uf0b7]/gu, '\n•').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const marker = line.match(bullet);
    const content = line.slice(marker?.[0].length || 0).trim();
    const colon = content.indexOf(':');
    const label = (colon < 0 ? content : content.slice(0, colon)).trim().toLowerCase();
    const value = colon < 0 ? '' : content.slice(colon + 1).trim();
    if (entry && Object.hasOwn(fields, label) && value) {
      entry[fields[label]] = value;
      continue;
    }
    let title = content;
    if (!marker && section.test(label)) {
      // A singular "Certificate: X" is a standalone field, not the start of a list.
      inSection = !value || /s$/i.test(label);
      inBullet = false;
      entry = null;
      if (!value) continue;
      title = value;
    } else if (!marker && label.split(/\s+(?:&|and)\s+/i).every(name => sectionTitle.test(name) || projectsHeading.test(name))) {
      inSection = false;
      entry = null;
      continue;
    } else if (!inSection || !title || /^(?:https?:\/\/|credential (?:id|url)\s*:)/i.test(title)) {
      continue;
    } else if (!marker && inBullet && entry) {
      // Text after a bullet can wrap onto a second line in a PDF.
      entry[entry.issuer ? 'issuer' : 'title'] += ' ' + title;
      continue;
    }
    const [name, issuer = '', issueDate = ''] = title.split(/\s+[—–]\s+|\s*\|\s*/);
    if (!name.trim()) continue;
    entry = { title: name.trim(), issuer: issuer.trim(), tag: '', issueDate: issueDate.trim() };
    entries.push(entry);
    inBullet = Boolean(marker);
  }
  return entries;
}

const clean = value => typeof value === 'string' ? value.trim() : '';
const key = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();

/**
 * Merge certificate lists while keeping distinct issuers separate and filling missing metadata.
 * @param {...Array<object|string>} lists
 * @returns {Array<{title: string, issuer: string, tag: string, issueDate: string}>}
 */
function mergeCertificates(...lists) {
  const merged = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const title = clean(typeof item === 'string' ? item : item?.title || item?.name);
      if (!title) continue;
      const issuer = clean(item.issuer);
      const issuerName = key(issuer);
      // Two organizations can award different credentials with the same course title.
      const existing = merged.find(c => key(c.title) === key(title) &&
        (!issuer || !c.issuer || (' ' + key(c.issuer) + ' ').includes(' ' + issuerName + ' ') ||
          (' ' + issuerName + ' ').includes(' ' + key(c.issuer) + ' ')));
      if (existing) {
        existing.issuer ||= issuer;
        existing.tag ||= clean(item.tag);
        existing.issueDate ||= clean(item.issueDate);
      } else merged.push({ title, issuer, tag: clean(item.tag), issueDate: clean(item.issueDate) });
    }
  }
  return merged;
}

module.exports = { readCertificates, mergeCertificates };
