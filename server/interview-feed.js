const cheerio = require('cheerio');
const { readBounded } = require('./read-response');

const ARCHIVE = 'https://www.geeksforgeeks.org/category/experiences/interview-experiences/';
const REFRESH_MS = 15 * 60_000;
const RETRY_MS = 60_000;

function readExperiences(html) {
  const $ = cheerio.load(html);
  const page = JSON.parse($('#__NEXT_DATA__').text());
  const articles = page.props?.pageProps?.tagCategoryArticlesData?.article;
  const experiences = new Map();
  for (const article of Array.isArray(articles) ? articles : []) {
    if (typeof article?.article_title !== 'string' || typeof article.article_link !== 'string') continue;
    const title = article.article_title.trim();
    const url = URL.parse(article.article_link, ARCHIVE);
    if (!title || !url || url.origin !== 'https://www.geeksforgeeks.org' ||
        !/^\/interview-experiences\/[\w-]+\/$/i.test(url.pathname)) continue;
    const href = url.origin + url.pathname;
    const date = typeof article.last_modified_at === 'string' && article.last_modified_at.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    const timestamp = date ? Date.parse(date) : NaN;
    const updated = Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(date) ? date : null;
    experiences.set(href, { title, url: href, updated });
  }
  if (!experiences.size) throw new Error('The archive did not list any interview experiences.');
  return [...experiences.values()];
}

function createInterviewFeed(request = fetch, now = Date.now) {
  let cachedFeed = { experiences: [], lastSuccess: null, stale: true };
  let nextRefreshAt = 0;
  let refreshInProgress;

  async function refresh() {
    try {
      const response = await request(ARCHIVE, { redirect: 'error', signal: AbortSignal.timeout(10_000) });
      const html = await readBounded(response, 2_000_000);
      const experiences = readExperiences(html.toString('utf8'));
      cachedFeed = { experiences, lastSuccess: new Date(now()).toISOString(), stale: false };
      nextRefreshAt = now() + REFRESH_MS;
    } catch (error) {
      cachedFeed = { ...cachedFeed, stale: true };
      nextRefreshAt = now() + RETRY_MS;
      console.warn('Interview archive refresh failed:', error.message);
    }
    return cachedFeed;
  }

  return function getFeed() {
    if (now() >= nextRefreshAt && !refreshInProgress) {
      refreshInProgress = refresh().finally(() => { refreshInProgress = null; });
    }
    return refreshInProgress || cachedFeed;
  };
}

module.exports = { createInterviewFeed };
