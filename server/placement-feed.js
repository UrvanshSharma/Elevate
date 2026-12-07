const { readBounded } = require('./read-response');

const boards = [
  { company: 'HackerRank', board: 'hackerrank' },
  { company: 'Rubrik', board: 'rubrik' },
  { company: 'Stripe', board: 'stripe' }
];
const india = /\b(india|bengaluru|bangalore|hyderabad|pune|gurugram|gurgaon|noida|chennai|mumbai|delhi)\b/i;
const tech = /\b(software|developer|engineering|data|machine learning|ai|technical|technology|qa|sde|systems?|security|cloud)\b/i;
const earlyCareer = /\b(intern(ship)?|new grad(uate)?|graduate|entry[ -]level|junior|trainee|apprentice(ship)?|associate)\b|\b(engineer|developer|sde)\s*[-–]?\s*(I|1)\b/i;
const senior = /\b(senior|sr\.?|staff|principal|lead|manager|director)\b/i;

async function loadBoard({ company, board }, fetchJobs) {
  const response = await fetchJobs('https://boards-api.greenhouse.io/v1/boards/' + board + '/jobs', {
    signal: AbortSignal.timeout(10000)
  });
  const { jobs } = JSON.parse(await readBounded(response, 5 * 1024 * 1024));
  if (!Array.isArray(jobs)) throw new Error('Missing job list');
  return jobs.flatMap(job => {
    const role = job?.title?.trim();
    const location = job?.location?.name?.trim();
    if (!india.test(location) || !tech.test(role) || !earlyCareer.test(role) || senior.test(role) ||
        !/^https:\/\//i.test(job?.absolute_url)) return [];
    return [{ companyName: company, role, location, applyUrl: job.absolute_url, updatedAt: job.updated_at || '' }];
  });
}

// Keep each employer's last successful response separately. A successful empty
// list clears closed jobs, even while a different board is temporarily offline.
function createPlacementFeed({ fetchJobs = (...args) => fetch(...args), now = Date.now } = {}) {
  const cache = new Map();
  let pending;
  let lastResult;
  let retryAt = 0;
  async function refresh() {
    const responses = await Promise.allSettled(boards.map(board => loadBoard(board, fetchJobs)));
    const checked = now();
    let failed = 0;
    for (const [i, response] of responses.entries()) {
      const board = boards[i].board;
      if (response.status === 'fulfilled') cache.set(board, { drives: response.value, checked });
      else {
        failed++;
        if (checked - (cache.get(board)?.checked ?? 0) >= 86400000) cache.delete(board);
      }
    }
    const unique = new Map();
    for (const { drives } of cache.values()) {
      for (const drive of drives) unique.set(drive.applyUrl, drive);
    }
    const drives = [...unique.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    lastResult = { status: cache.size ? 'ok' : 'unavailable', source: 'employers', partial: failed > 0, drives };
    retryAt = checked + (failed ? 60000 : 15 * 60000);
    return lastResult;
  }
  return function getDrives() {
    if (lastResult && now() < retryAt) return lastResult;
    pending ??= refresh().finally(() => { pending = null; });
    return pending;
  };
}

module.exports = { createPlacementFeed };
