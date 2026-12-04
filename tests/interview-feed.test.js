const test = require('node:test');
const assert = require('node:assert/strict');
const { createInterviewFeed } = require('../server/interview-feed');

const url = 'https://www.geeksforgeeks.org/interview-experiences/example-engineer/';
function archive(title, articleUrl = url) {
  const article = { article_link: articleUrl, article_title: title, last_modified_at: '2026-06-01T14:30:00' };
  const rows = [article, { ...article, article_link: articleUrl + '?ref=list' },
    { ...article, article_link: 'https://example.org/interview-experiences/other/' }];
  const data = { props: { pageProps: { tagCategoryArticlesData: { article: rows } } } };
  return new Response('<script id="__NEXT_DATA__" type="application/json">' + JSON.stringify(data) + '</script>');
}

test('interview feed shares refreshes, keeps good articles during an outage and retries', async () => {
  let now = 0, calls = 0;
  const responses = [() => archive('First interview'), () => new Response('<html>Unavailable</html>'),
    () => archive('New interview', url.replace('example-engineer', 'new-interview'))];
  const getFeed = createInterviewFeed(async () => responses[calls++](), () => now);
  const [first, same] = await Promise.all([getFeed(), getFeed()]);
  assert.equal(calls, 1);
  assert.deepEqual(first.experiences, [{ url, title: 'First interview', updated: '2026-06-01' }]);
  assert.deepEqual(same, first);
  now += 14 * 60_000;
  assert.equal(await getFeed(), first);
  now += 60_000;
  const stale = await getFeed();
  assert.deepEqual(stale, { ...first, stale: true });
  assert.equal(await getFeed(), stale);
  now += 60_000;
  const recovered = await getFeed();
  assert.equal(recovered.stale, false);
  assert.equal(recovered.experiences[0].title, 'New interview');
  assert.notEqual(recovered.experiences[0].url, first.experiences[0].url);
  assert.equal(calls, 3);
});

test('an unavailable archive on first use stays empty until live articles arrive', async () => {
  let now = 0;
  const getFeed = createInterviewFeed(async () => now ? archive('Recovered article') : new Response('', { status: 503 }), () => now);
  assert.deepEqual(await getFeed(), { experiences: [], lastSuccess: null, stale: true });
  now += 60_000;
  assert.equal((await getFeed()).experiences[0].title, 'Recovered article');
});

test('a malformed archive entry cannot hide valid articles or display an invalid date', async () => {
  const article = { article_link: url, article_title: 'Engineer interview', last_modified_at: 123 };
  const rows = [null, { ...article, article_title: 123 }, article,
    { ...article, article_link: url.replace('example-engineer', 'another'), last_modified_at: '2026-02-31' }];
  const data = { props: { pageProps: { tagCategoryArticlesData: { article: rows } } } };
  const feed = createInterviewFeed(async () => new Response('<script id="__NEXT_DATA__">' + JSON.stringify(data) + '</script>'));
  const result = await feed();
  assert.equal(result.stale, false);
  assert.deepEqual(result.experiences.map(item => item.updated), [null, null]);
});
