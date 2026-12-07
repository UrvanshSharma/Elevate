const router = require('express').Router();
const { optionalAuth } = require('../middleware/auth');
const { getApiKey, getAccountApiKey, generateJson } = require('../gemini');
const { createPlacementFeed } = require('../placement-feed');

const employerListings = createPlacementFeed();
let recentSearch;
let pendingSearch;
let failedSearch;

async function searchDrives(key) {
  const today = new Date().toISOString().slice(0, 10);
  const prompt = `Use Google Search to find up to 12 currently open campus hiring drives, software internships and graduate
engineering jobs in India as of ${today}. Use the employer's current posting or application page for each result.
Return ONLY a JSON array, with companyName, role, location, eligibility, salary, deadline, status, applyUrl.
Copy the actual application URL. Include the graduation batch only if listed. Leave unpublished details empty.
Exclude closed roles and general careers homepages. If there are no matching openings return [].`;
  let response;
  try {
    response = await generateJson(prompt, key, { model: 'gemini-flash-latest', search: true, timeout: 30000 });
  } catch (error) {
    if (![404, 429, 503].includes(error.status)) throw error;
    response = await generateJson(prompt, key, { search: true, timeout: 15000 });
  }
  const { result, searchSuggestions } = response;
  if (!Array.isArray(result)) throw new Error('Unexpected job search response');
  const drives = result.filter(job => typeof job?.companyName === 'string' && job.companyName.trim() &&
    typeof job.role === 'string' && job.role.trim() && typeof job.applyUrl === 'string' && /^https:\/\//i.test(job.applyUrl));
  if (!drives.length) return null;
  return { status: 'ok', source: 'gemini', drives, searchSuggestions };
}

// The search is for public Indian placement listings and contains no profile data.
async function getSearchResults(key, owner) {
  if (recentSearch && recentSearch.until > Date.now()) return recentSearch.result;
  if (failedSearch?.owner === owner && failedSearch.until > Date.now()) return null;
  pendingSearch ??= searchDrives(key).then(result => {
    if (result) recentSearch = { result, until: Date.now() + 5 * 60000 };
    return result;
  }).catch(error => {
    failedSearch = { owner, until: Date.now() + 60000 };
    console.warn('Placement search unavailable:', error.status || error.name);
    return null;
  }).finally(() => { pendingSearch = null; });
  return pendingSearch;
}

router.get('/drives/live', optionalAuth, async (req, res) => {
  const key = req.user && await getAccountApiKey(req.user.id);
  const result = (key && await getSearchResults(key, getApiKey() ? 'service' : req.user.id)) || await employerListings();
  res.set('Cache-Control', 'no-store').status(result.status === 'ok' ? 200 : 503).json(result);
});

module.exports = router;
