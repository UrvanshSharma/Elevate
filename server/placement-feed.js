const { load } = require('cheerio');
const { readBounded } = require('./read-response');
const { DAY, dailySearch, localSearchStore } = require('./storage/placement-search');

const boards = [
  ['Greenhouse', 'hackerrank', 'HackerRank'], ['Greenhouse', 'rubrik', 'Rubrik'],
  ['Greenhouse', 'stripe', 'Stripe'], ['Greenhouse', 'scopely', 'Scopely'],
  ['Lever', 'hevodata', 'Hevo Data'], ['Lever', 'Wayground', 'Wayground'],
  ['Lever', 'merklescience', 'Merkle Science'], ['Lever', 'fampay', 'Fam'],
  ['Lever', 'veeva', 'Veeva Systems'], ['Lever', 'neuron7', 'Neuron7.ai']
];
const india = /\b(india|bengaluru|bangalore|hyderabad|pune|gurugram|gurgaon|noida|chennai|mumbai|delhi)\b/i;
const tech = /\b(software|developer|engineering|engineer|data|machine learning|ai|technical|qa|sde|systems?|security|cloud|frontend|backend|devops)\b/i;
const earlyCareer = /\b(intern(ship)?|new grad(uate)?|graduate|entry[ -]level|junior|trainee|apprentice(ship)?|associate)\b|\b(engineer|developer|sde)\s*[-â€“]?\s*(I|1)\b/i;
const senior = /\b(senior|sr\.?|staff|principal|lead|manager|director)\b/i;
const dateLabel = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', month: 'short', day: '2-digit', year: 'numeric' });

function matchingRole(role, location) {
  return india.test(location) && tech.test(role) && earlyCareer.test(role) && !senior.test(role);
}

function readableHtml(html) {
  // Greenhouse sometimes sends entity-encoded markup. Lever sends HTML directly.
  if (/&lt;(?:p|div|ul|li|span|strong)\b/i.test(html)) html = load(html).text();
  return load(html.replace(/<\/(?:p|li|div|h[1-6])>|<br\s*\/?>/gi, '\n')).text();
}

function deadlineTime(cutoff, description) {
  if (!cutoff) {
    const match = description.match(/(?:application deadline|apply by|applications close)\s*[:–-]?\s*(\d{4}-\d{2}-\d{2}|[A-Za-z]{3,9} \d{1,2}, \d{4}|\d{1,2} [A-Za-z]{3,9} \d{4})\b/i);
    cutoff = match?.[1];
  }
  if (!cutoff) return NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(cutoff)) return Date.parse(cutoff + 'T23:59:59.999+05:30');
  if (!/T\d{2}:/.test(cutoff)) return Date.parse(cutoff + ' 23:59:59.999 GMT+0530');
  return Date.parse(cutoff);
}

function listing(company, role, location, applyUrl, description, cutoff) {
  if (!/^https:\/\//i.test(applyUrl)) return [];
  const lines = description.split(/\n+/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const cohort = lines.filter(line => /\b(?:20\d\d\s+(?:graduates|batch)|(?:graduating|class of|batch of)\s*[:(]?\s*20\d\d)\b/i.test(line));
  if (cohort.length && !cohort.some(line => /\b2026\b/.test(line))) return [];
  if (lines.some(line => /(?:^|\bminimum\s+|\bat least\s+)(?:[2-9]|\d{2})\s*(?:\+|[-–]\s*\d+)?\s*years?\s+(?:of\s+)?(?:relevant |professional |work )?experience/i.test(line))) return [];
  const experience = lines.find(line => line.length <= 300 && /\b(?:0\s*[-–]\s*[12]|1\+)\s*years?\b|\bfreshers?\b/i.test(line));
  const degree = lines.find(line => line.length <= 340 && /\bfreshers?\b|\b(?:bachelor.s|bachelor|graduate|degree)\b.{0,45}\b(?:engineering|computer science|related field)\b/i.test(line));
  const expiresAt = deadlineTime(cutoff, description);
  return [{ companyName: company, role, location, applyUrl, status: 'Employer listing',
    eligibility: cohort.find(line => /\b2026\b/.test(line)) || experience || degree || 'Check the employer posting for graduation and experience requirements.',
    deadline: Number.isFinite(expiresAt) ? dateLabel.format(expiresAt) : 'Not Disclosed',
    ...(Number.isFinite(expiresAt) && { expiresAt }) }];
}

async function loadBoard([platform, board, company], fetchJobs) {
  async function json(url) {
    const response = await fetchJobs(url, { signal: AbortSignal.timeout(12000) });
    return JSON.parse(await readBounded(response, 12 * 1024 * 1024));
  }
  if (platform === 'Lever') {
    const jobs = await json('https://api.lever.co/v0/postings/' + board + '?mode=json');
    return jobs.flatMap(job => {
      const location = job.categories?.location || '';
      if (!matchingRole(job.text, location)) return [];
      const description = readableHtml([job.description, ...(job.lists || []).map(list => list.content), job.additional].join('<br>'));
      return listing(company, job.text, location, job.applyUrl, description);
    });
  }
  const base = 'https://boards-api.greenhouse.io/v1/boards/' + board + '/jobs';
  const { jobs } = await json(base);
  const matches = jobs.filter(job => matchingRole(job.title, job.location?.name));
  const results = await Promise.all(matches.map(async job => {
    const detail = await json(base + '/' + job.id);
    const description = readableHtml(detail.content || '');
    return listing(company, job.title, job.location.name, job.absolute_url, description, detail.application_deadline);
  }));
  return results.flat();
}

function createPlacementFeed({ fetchJobs = (...args) => fetch(...args), now = Date.now,
  store = localSearchStore(), sources = boards } = {}) {
  const refresh = dailySearch(store, async (_, previous, checked) => {
    const byBoard = {};
    let failed = 0;
    await Promise.all(sources.map(async source => {
      const board = source[1];
      try {
        const drives = await loadBoard(source, fetchJobs);
        const prior = new Map(previous?.byBoard?.[board]?.drives.map(job => [job.applyUrl, job]) || []);
        for (const job of drives) {
          const saved = prior.get(job.applyUrl);
          if (job.expiresAt === undefined && saved?.expiresAt !== undefined) {
            job.deadline = saved.deadline;
            job.expiresAt = saved.expiresAt;
          }
        }
        byBoard[board] = { drives, checked };
      } catch {
        failed++;
        if (previous?.byBoard?.[board]) byBoard[board] = previous.byBoard[board];
      }
    }));
    return { byBoard, failed };
  }, now);
  return async () => {
    const snapshot = await refresh(undefined, true);
    const unique = new Map();
    for (const { drives, checked } of Object.values(snapshot?.byBoard || {})) {
      for (const job of drives) {
        if (job.expiresAt !== undefined ? now() <= job.expiresAt : now() < checked + DAY) unique.set(job.applyUrl, job);
      }
    }
    const drives = [...unique.values()].sort((a, b) =>
      (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity) || a.companyName.localeCompare(b.companyName) || a.role.localeCompare(b.role));
    return { status: drives.length || snapshot?.failed < sources.length ? 'ok' : 'unavailable',
      source: 'employers', partial: Boolean(snapshot?.failed), drives };
  };
}

module.exports = { createPlacementFeed };
