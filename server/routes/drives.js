const router = require('express').Router();
const { optionalAuth } = require('../middleware/auth');
const { getApiKey, getAccountApiKey, generateJson } = require('../gemini');
const { createPlacementFeed } = require('../placement-feed');

const employerListings = createPlacementFeed();
let recentSearch;
let pendingSearch;
let failedSearch;

const DRIVE_MODELS = ['gemini-flash-latest', 'gemini-3.5-flash-lite'];

function buildDrivePrompt(today) {
  return `Current date: ${today}. Use Google Search to find at least 10 currently active software jobs, fresher hiring opportunities, graduate recruitment programs, and software internships in India for candidates graduating in 2026. Aim for 10 to 15 results whenever enough qualifying opportunities exist.
Search broadly across established mid-sized technology companies, Indian IT services firms, SaaS companies, engineering and consulting firms, growing startups with an established business presence, multinational corporations, and large product companies.
Do not focus mainly on famous companies such as Google, Microsoft, Amazon, or Adobe. Include ordinary, reputable companies that students can realistically apply to, such as mid-sized software firms and IT service providers. Avoid tiny local businesses, unverified companies, suspicious recruiters, training institutes advertising jobs, and companies that cannot be reliably identified.
Search multiple sources, including official career portals, employer-hosted application forms, Workday, Greenhouse, Lever, and other authorized recruitment platforms.
Prioritize roles suitable for B.E./B.Tech students in Computer Science, IT, AI/ML, and related engineering branches (Java, Python, backend, frontend, full-stack, QA automation, data engineering, AI/ML, DevOps).
For each opportunity, verify that:
- The role is currently accepting applications, or current reliable evidence explicitly confirms ongoing shortlisting or interviews for the same hiring cycle.
- Official sources establish eligibility for 2026 graduates in India.
- The deadline is verified, or applications are explicitly confirmed open without a disclosed deadline.
- The applyUrl is the direct, verified application link for the exact advertised role (no generic homepages, generic careers pages, or search links).
If salary is unavailable, use "Not Disclosed". If the deadline is unavailable, use "Not Disclosed" only when applications are explicitly confirmed open.
Use only these status values: "Open Drive" for applications currently accepting submissions, or "Shortlisting" when ongoing candidate processing for the same hiring cycle is explicitly confirmed.
Exclude closed, expired, cancelled, withdrawn, filled, duplicate, or unverifiable opportunities.
Sort opportunities by the nearest verified future deadline first, followed by verified shortlisting opportunities.
Return ONLY a valid JSON array with no introductory text, explanations, Markdown fences, or citations outside the JSON.
Each object must contain exactly these seven keys in this order:
[
  {
    "companyName": "Company Name",
    "role": "Exact Official Role Title",
    "eligibility": "Verified eligibility requirements for 2026 graduates in India",
    "salary": "Verified annual package or monthly stipend, or Not Disclosed",
    "deadline": "MMM DD, YYYY or Not Disclosed",
    "status": "Open Drive",
    "applyUrl": "Verified direct application URL"
  }
]
If no qualifying openings are found, return [].`;
}

async function searchDrives(key) {
  const prompt = buildDrivePrompt(new Date().toISOString().slice(0, 10));
  let response;
  let lastError;
  for (const model of DRIVE_MODELS) {
    try {
      response = await generateJson(prompt, key, { model, search: true, timeout: 45000 });
      break;
    } catch (error) {
      lastError = error;
      if (error.invalidKey || [401, 403].includes(error.status)) throw error;
    }
  }
  if (!response) throw lastError || new Error('Placement search failed.');
  const { result, searchSuggestions } = response;
  if (!Array.isArray(result)) throw new Error('Unexpected job search response');
  const cleanText = value => typeof value === 'string' ? value.trim() : '';
  const drives = result
    .filter(job => cleanText(job?.companyName) && cleanText(job?.role) && /^https:\/\//i.test(cleanText(job?.applyUrl)))
    .map(job => ({
      companyName: cleanText(job.companyName),
      role: cleanText(job.role),
      ...(cleanText(job.location) && { location: cleanText(job.location) }),
      eligibility: cleanText(job.eligibility),
      salary: cleanText(job.salary) || 'Not Disclosed',
      deadline: cleanText(job.deadline) || 'Not Disclosed',
      status: cleanText(job.status) === 'Shortlisting' ? 'Shortlisting' : 'Open Drive',
      applyUrl: cleanText(job.applyUrl)
    }));
  if (!drives.length) return null;
  return { status: 'ok', source: 'gemini', drives, searchSuggestions };
}

// The search is for public Indian placement listings and contains no profile data.
async function getSearchResults(key, owner, force = false) {
  if (!force && recentSearch && recentSearch.until > Date.now()) return recentSearch.result;
  if (!force && failedSearch?.owner === owner && failedSearch.until > Date.now()) return null;
  pendingSearch ??= searchDrives(key).then(result => {
    if (result) {
      failedSearch = null;
      recentSearch = { result, until: Date.now() + 5 * 60000 };
    }
    return result;
  }).catch(error => {
    failedSearch = { owner, until: Date.now() + 60000 };
    console.warn('Placement search unavailable:', error.status || error.message || error.name);
    return null;
  }).finally(() => { pendingSearch = null; });
  return pendingSearch;
}

router.get('/drives/live', optionalAuth, async (req, res) => {
  const key = req.user ? await getAccountApiKey(req.user.id) : getApiKey();
  const force = req.query.refresh === '1';
  const owner = getApiKey() ? 'service' : (req.user?.id || 'guest');
  const result = (key && await getSearchResults(key, owner, force)) || await employerListings();
  res.set('Cache-Control', 'no-store').status(result.status === 'ok' ? 200 : 503).json(result);
});

module.exports = router;
