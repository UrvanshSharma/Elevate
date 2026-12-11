const express = require('express');
const { createPlacementFeed } = require('../placement-feed');
const { optionalAuth } = require('../middleware/auth');
const { getApiKey, getAccountApiKey, generateJson } = require('../gemini');

const { DAY, dailySearch } = require('../storage/placement-search');

const DRIVE_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];

function buildDrivePrompt(today) {
  return `Today is ${today} in India. Suggest 10–15 employers and realistic roles or recurring hiring programs to explore for a 2026 engineering graduate in India.
Include established IT services companies, mid-sized software firms and product companies. Cover graduate engineer trainees, associate software engineers, QA, data engineering and internships. These are career suggestions; current vacancies need not be confirmed.
Return a JSON array. Each item needs companyName and role. For applyUrl use the official employer careers page, or a role-specific application page if known. Leave it empty if unsure; never guess a requisition ID. Include eligibility and salary only when known. Supply deadline only for a known application cutoff for this particular intake (MMM DD, YYYY); otherwise use "Not Disclosed". Do not estimate salaries, eligibility cutoffs, or deadlines. Return [] if you have no suggestions.`;
}

function careersUrl(value) {
  try {
    const text = typeof value === 'string' ? value.trim() : '';
    const markdownLink = /^\[[^\]]*\]\((https:\/\/[^\s]+)\)$/.exec(text);
    const url = new URL(markdownLink ? markdownLink[1] : text);
    if (url.protocol === 'https:' && !url.username && !url.password) {
      url.hash = '';
      return url.href;
    }
  } catch {}
  return '';
}

async function searchDrives(key) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const prompt = buildDrivePrompt(today);
  let drives;
  let lastError;
  for (const model of DRIVE_MODELS) {
    try {
      drives = await generateJson(prompt, key, { model, timeout: 45000 });
      break;
    } catch (error) {
      lastError = error;
      if (error.invalidKey || ![404, 503].includes(error.status)) throw error;
    }
  }
  if (!drives) throw lastError || new Error('Gemini job search did not return a result.');
  if (!Array.isArray(drives)) throw new Error('Unexpected job search response');
  const cleanText = value => typeof value === 'string' ? value.trim() : '';
  const listings = [];
  for (const job of drives) {
    const companyName = cleanText(job?.companyName);
    const role = cleanText(job?.role);
    if (!companyName || !role) continue;
    const deadline = cleanText(job.deadline);
    listings.push({
      companyName, role,
      eligibility: cleanText(job.eligibility),
      salary: cleanText(job.salary) || 'Not Disclosed',
      deadline: /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(deadline) && Number.isFinite(deadlineEnd({ deadline }))
        ? deadline : 'Not Disclosed',
      status: 'Suggested',
      applyUrl: careersUrl(job.applyUrl)
    });
  }
  return listings;
}

function deadlineEnd(job) {
  return Date.parse(job.deadline + ' 23:59:59.999 GMT+0530');
}

function activeListings(snapshot, now) {
  if (snapshot?.result?.source !== 'gemini') return [];
  const checkedAt = snapshot.result.checkedAt ?? (snapshot.nextCheck - DAY);
  return snapshot.result.drives.filter(job => job.deadline === 'Not Disclosed'
    ? checkedAt + DAY > now : deadlineEnd(job) >= now);
}

function postingKey(job) {
  const url = job.applyUrl ? new URL(job.applyUrl) : null;
  url?.searchParams.sort();
  const link = url ? url.origin + url.pathname.replace(/\/$/, '') + url.search : '';
  return JSON.stringify([job.companyName.trim().toLowerCase(), job.role.trim().toLowerCase(), link]);
}

async function searchOnce(key, previous, now) {
  const saved = activeListings(previous, now);
  try {
    const fresh = await searchDrives(key);
    const postings = new Map();
    for (const job of saved) {
      if (job.deadline !== 'Not Disclosed') postings.set(postingKey(job), job);
    }
    for (const job of fresh) {
      const id = postingKey(job);
      const prior = postings.get(id);
      postings.set(id, prior && job.deadline === 'Not Disclosed' ? { ...job, deadline: prior.deadline } : job);
    }
    const drives = [...postings.values()].filter(job => job.deadline === 'Not Disclosed' || deadlineEnd(job) >= now);
    drives.sort((a, b) => {
      return (deadlineEnd(a) || Infinity) - (deadlineEnd(b) || Infinity);
    });
    return { result: { source: 'gemini', drives, checkedAt: now }, warning: '' };
  } catch (error) {
    console.warn('Placement search unavailable:', error.status || error.message, error.quotaMetric || '');
    const warning = error.status === 429 ? 'Google rate-limited the daily placement search.' : 'Placement search is temporarily unavailable.';
    const result = previous?.result ? { ...previous.result, drives: saved,
      checkedAt: previous.result.checkedAt ?? (previous.nextCheck - DAY) } : null;
    return { result, warning };
  }
}

function createDriveRouter(store, employerStore) {
  const router = express.Router();
  const getEmployers = createPlacementFeed({ store: employerStore });
  const getSearch = dailySearch(store, searchOnce);
  router.get('/drives/live', optionalAuth, async (req, res) => {
    const employers = await getEmployers();
    res.set('Cache-Control', 'no-store');
    const postings = employers.drives.slice(0, 10);
    if (postings.length >= 7) return res.json({ status: 'ok', source: 'employers', drives: postings });
    const key = req.user ? await getAccountApiKey(req.user.id) : getApiKey();
    const search = await getSearch(key);
    const suggested = activeListings(search, Date.now());
    const urls = new Set(postings.map(job => job.applyUrl));
    const titles = new Set(postings.map(job => (job.companyName + '|' + job.role).toLowerCase()));
    const extras = suggested.filter(job => !urls.has(job.applyUrl) && !titles.has((job.companyName + '|' + job.role).toLowerCase()));
    const drives = [...postings, ...extras].slice(0, 10);
    const source = postings.length ? (drives.length > postings.length ? 'mixed' : 'employers') : 'gemini';
    const warning = search?.warning || (!search?.result ? 'Placement search is temporarily unavailable.' : '');
    const unavailable = Boolean(warning && !drives.length);
    res.status(unavailable ? 503 : 200).json({
      status: unavailable ? 'unavailable' : 'ok', source, drives,
      ...(warning && !postings.length && { searchWarning: warning })
    });
  });
  return router;
}

module.exports = { createDriveRouter };
