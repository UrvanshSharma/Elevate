const test = require('node:test');
const assert = require('node:assert/strict');
const { createPlacementFeed } = require('../server/placement-feed');

test('employer refreshes remove closed jobs, retain recent listings on an outage and expire old results', async () => {
  let time = 0;
  let calls = 0;
  let failStripe = false;
  let closed = false;
  const getDrives = createPlacementFeed({ now: () => time, fetchJobs: async url => {
    calls++;
    if (failStripe && url.includes('/stripe/')) return new Response('', { status: 503 });
    const job = { title: 'Software Engineering Intern', location: { name: 'Bengaluru' }, absolute_url: 'https://example.com/jobs/' + calls };
    const jobs = closed ? [] : [job, { ...job, title: 'Senior Software Engineer I' },
      { ...job, location: { name: 'Indiana' } }, { ...job, absolute_url: 'javascript:void(0)' }];
    return Response.json({ jobs });
  } });
  const [a, b] = await Promise.all([getDrives(), getDrives()]);
  assert.deepEqual(a, b);
  assert.equal(a.drives.length, 3);
  assert.equal(calls, 3);
  closed = true;
  failStripe = true;
  time += 16 * 60000;
  const partial = await getDrives();
  assert.equal(partial.partial, true);
  assert.deepEqual(partial.drives.map(d => d.companyName), ['Stripe']);
  time += 86400000;
  assert.deepEqual((await getDrives()).drives, []);
  failStripe = false;
  time += 60001;
  assert.deepEqual(await getDrives(), { status: 'ok', source: 'employers', partial: false, drives: [] });
});

test('a cold start with no reachable boards reports an outage', async () => {
  const getDrives = createPlacementFeed({ fetchJobs: async () => { throw new Error('offline'); } });
  assert.equal((await getDrives()).status, 'unavailable');
});

test('Gemini search extracts JSON wrapped in prose and falls back across models', async t => {
  const { generateJson, extractJsonBlock } = require('../server/gemini');
  assert.deepEqual(extractJsonBlock('Here are the openings:\n```json\n[{"companyName":"Zoho"}]\n```\nSources: [1]'), [{ companyName: 'Zoho' }]);

  const calls = [];
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const target = String(url);
    if (!target.startsWith('https://generativelanguage.googleapis.com/')) return realFetch(url, options);
    calls.push(target);
    if (calls.length === 1) return new Response('', { status: 404 });
    return Response.json({
      candidates: [{
        content: { parts: [{ text: 'Found 1 drive:\n```json\n[{"companyName":"Zoho","role":"Software Developer","eligibility":"2026 B.E./B.Tech","salary":"Not Disclosed","deadline":"Not Disclosed","status":"Open Drive","applyUrl":"https://careers.zoho.com/jobs/123"}]\n```' }] },
        groundingMetadata: { groundingChunks: [{ web: { uri: 'https://careers.zoho.com/jobs/123' } }] }
      }]
    });
  });

  const app = require('../server.js');
  const env = process.env.NODE_ENV;
  const key = process.env.GEMINI_API_KEY;
  t.after(() => {
    process.env.NODE_ENV = env;
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
  });
  process.env.NODE_ENV = 'production';
  process.env.GEMINI_API_KEY = 'test-search-key';

  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/drives/live?refresh=1');
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.source, 'gemini');
  assert.equal(data.drives.length, 1);
  assert.equal(data.drives[0].companyName, 'Zoho');
  assert.equal(calls.length, 2);

  const empty = await (async () => {
    t.mock.method(globalThis, 'fetch', async () => Response.json({ candidates: [{ content: { parts: [{ text: '[]' }] } }] }));
    return generateJson('find jobs', 'test-search-key', { search: true });
  })();
  assert.deepEqual(empty.result, []);
});
