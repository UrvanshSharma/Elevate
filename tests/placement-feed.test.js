const test = require('node:test');
const assert = require('node:assert/strict');
const { createPlacementFeed } = require('../server/placement-feed');
const { DAY, dailySearch, localSearchStore } = require('../server/storage/placement-search');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

test('dashboard shows dated suggestions during outages, prefers API results and expires demo cards in India', async t => {
  const auth = require('../client/js/auth');
  const app = require('../client/js/app');
  const source = {};
  const cards = { querySelectorAll: () => [], replaceChildren() { this.innerHTML = ''; } };
  const originalDocument = global.document;
  global.document = { getElementById: id => ({ 'drive-source': source, 'company-list': cards }[id]) };
  t.after(() => {
    if (originalDocument === undefined) delete global.document;
    else global.document = originalDocument;
  });
  let now = Date.parse('2026-12-11T23:59:59.999+05:30');
  t.mock.method(Date, 'now', () => now);
  // Exercise a browser that only accepts ISO dates, including during an outage.
  const parse = Date.parse;
  t.mock.method(Date, 'parse', value => /^\d{4}-/.test(value) ? parse(value) : NaN);
  let session = 0;
  t.mock.method(auth, 'getToken', () => String(session));
  let drives = [];
  let offline = true;
  t.mock.method(auth, 'sessionFetch', async () => {
    if (offline) throw Error('offline');
    return Response.json({ source: 'gemini', drives });
  });
  async function visit() {
    session++;
    return app.fetchLiveOpportunities();
  }
  assert.equal((await visit()).length, 6);
  assert.match(source.textContent, /Check current openings and availability with the employer\./);
  assert.match(cards.innerHTML, /jobs\.aon\.com\/jobs\/113134/);
  offline = false;
  drives = [{ companyName: 'From API', role: 'Developer' }];
  assert.deepEqual(await visit(), drives);
  assert.doesNotMatch(cards.innerHTML, /Byteridge/);
  drives = [];
  now++;
  assert.deepEqual((await visit()).map(job => job.companyName), ['IQVIA']);
  now += DAY;
  assert.deepEqual(await visit(), []);
  assert.equal(source.textContent, 'No jobs found.');
});

test('one daily placement attempt across visitors, refreshes, failures and local restarts', async t => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'elevate-drives-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const filename = path.join(folder, 'jobs.json');
  let time = 1000;
  let calls = 0;
  const start = () => dailySearch(localSearchStore(filename), async () => {
    calls++;
    return calls === 1 ? { warning: 'rate limited' } : { result: { drives: [] } };
  }, () => time);
  const first = start();
  assert.equal(await first(''), null);
  const attempts = await Promise.all([first('test-key'), first('other-key')]);
  assert.equal(calls, 1);
  assert.deepEqual(attempts[0], attempts[1]);
  time += DAY - 1;
  const restarted = start();
  assert.equal((await restarted('test-key')).warning, 'rate limited');
  assert.equal(calls, 1);
  time++;
  assert.deepEqual((await restarted('test-key')).result.drives, []);
  assert.deepEqual((await start()('')).result.drives, []);
  assert.equal(calls, 2);
});

test('employer refreshes run daily, remove closed jobs and expire old results on an outage', async () => {
  let time = 0;
  let calls = 0;
  let failStripe = false;
  let closed = false;
  const sources = ['first', 'second', 'stripe'].map(board => ['Lever', board, board]);
  const getDrives = createPlacementFeed({ sources, now: () => time, fetchJobs: async url => {
    calls++;
    if (failStripe && url.includes('/stripe?')) return new Response('', { status: 503 });
    const job = { text: 'Software Engineering Intern', categories: { location: 'Bengaluru' }, applyUrl: 'https://example.com/jobs/' + calls };
    const jobs = closed ? [] : [job, { ...job, text: 'Senior Software Engineer I' },
      { ...job, categories: { location: 'Indiana' } }, { ...job, applyUrl: 'javascript:void(0)' },
      { ...job, applyUrl: 'https://example.com/2027', description: '<p>Final year (graduating 2027) B.Tech students only</p>' }];
    return Response.json(jobs);
  } });
  const [a, b] = await Promise.all([getDrives(), getDrives()]);
  assert.deepEqual(a, b);
  assert.equal(a.drives.length, 3);
  assert.equal(calls, 3);
  closed = true;
  failStripe = true;
  time += 16 * 60000;
  assert.deepEqual(await getDrives(), a);
  assert.equal(calls, 3);
  time = 86400000;
  const partial = await getDrives();
  assert.equal(partial.partial, true);
  assert.deepEqual(partial.drives, []);
  time += 86400000;
  assert.deepEqual((await getDrives()).drives, []);
  failStripe = false;
  time += 86400000;
  assert.deepEqual(await getDrives(), { status: 'ok', source: 'employers', partial: false, drives: [] });
});

test('a cold start with no reachable boards reports an outage', async () => {
  const getDrives = createPlacementFeed({ fetchJobs: async () => { throw new Error('offline'); } });
  assert.equal((await getDrives()).status, 'unavailable');
});

test('Gemini search extracts JSON wrapped in prose and falls back across models', async t => {
  const { extractJsonBlock } = require('../server/gemini');
  assert.deepEqual(extractJsonBlock('Here are the openings:\n```json\n[{"companyName":"Zoho"}]\n```\nSources: [1]'), [{ companyName: 'Zoho' }]);

  const calls = [];
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const target = String(url);
    if (target.startsWith('https://boards-api.greenhouse.io') || target.startsWith('https://api.lever.co')) return new Response('', { status: 503 });
    if (!target.startsWith('https://generativelanguage.googleapis.com/')) return realFetch(url, options);
    const body = JSON.parse(options.body);
    assert.equal(body.tools, undefined);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    calls.push(target);
    if (calls.length === 1) return new Response('', { status: 503 });
    return Response.json({
      candidates: [{
        content: { parts: [{ text: JSON.stringify([
          { companyName: 'Zoho', role: 'Software Developer', applyUrl: '[Zoho careers](https://careers.zoho.com/)' },
          { companyName: 'Zoho', role: 'QA Engineer', applyUrl: 'https://careers.zoho.com/' },
          { companyName: 'Example', role: 'Graduate Engineer' },
          { companyName: 'Example', role: 'Graduate Engineer', applyUrl: 'javascript:void(0)' },
          { companyName: 'Missing role' }
        ]) }] }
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
  assert.equal(data.drives.length, 3);
  assert.equal(data.drives[0].applyUrl, 'https://careers.zoho.com/');
  assert.deepEqual(data.drives.map(job => job.role), ['Software Developer', 'QA Engineer', 'Graduate Engineer']);
  assert.ok(data.drives.every(job => job.status === 'Suggested'));
  assert.equal(data.drives[2].applyUrl, '');
  assert.equal(calls.length, 2);
  const repeated = await fetch('http://127.0.0.1:' + server.address().port + '/api/drives/live?refresh=1');
  assert.deepEqual(await repeated.json(), data);
  assert.equal(calls.length, 2);

});

test('daily Gemini-only feed retains individual deadlines and expires jobs at midnight in India', async t => {
  const { createApp } = require('../server/app');
  const env = process.env.NODE_ENV, key = process.env.GEMINI_API_KEY;
  t.after(() => {
    if (env === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = env;
    if (key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = key;
  });
  process.env.NODE_ENV = 'production';
  process.env.GEMINI_API_KEY = 'test-key';
  const first = Date.parse('2026-12-10T12:00:00+05:30');
  let time = first;
  t.mock.method(Date, 'now', () => time);
  const job = { companyName: 'Example', role: 'Engineer', status: 'Open Drive', eligibility: '2026 graduates' };
  const known = { ...job, deadline: 'Dec 12, 2026', applyUrl: 'https://example.org/jobs/1' };
  const undisclosed = { ...job, deadline: 'Not Disclosed', applyUrl: 'https://example.org/jobs/2' };
  let suggestions = [known, undisclosed];
  let failed = false;
  let calls = 0;
  const unexpected = [];
  const original = fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (String(url).startsWith('http://127.0.0.1:')) return original(url, options);
    if (['boards-api.greenhouse.io', 'api.lever.co'].includes(new URL(url).hostname)) return new Response('', { status: 503 });
    if (new URL(url).hostname !== 'generativelanguage.googleapis.com') {
      unexpected.push(String(url));
      throw Error('Unexpected external request');
    }
    calls++;
    assert.equal(JSON.parse(options.body).tools, undefined);
    if (failed) return new Response('', { status: 429 });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(suggestions) }] } }] });
  });
  const server = createApp().listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const read = async () => (await fetch('http://127.0.0.1:' + server.address().port + '/api/drives/live')).json();
  assert.equal((await read()).drives.length, 2);
  time += DAY;
  delete process.env.GEMINI_API_KEY;
  const withoutKey = await read();
  assert.deepEqual(withoutKey.drives.map(row => row.applyUrl), [known.applyUrl]);
  assert.equal(calls, 1);
  process.env.GEMINI_API_KEY = 'test-key';
  failed = true;
  const outage = await read();
  assert.deepEqual(outage.drives.map(row => row.applyUrl), [known.applyUrl]);
  assert.match(outage.searchWarning, /rate-limited/);
  time += DAY;
  failed = false;
  suggestions = [];
  const recovered = await read();
  assert.equal(recovered.searchWarning, undefined);
  assert.equal(recovered.drives.length, 1);
  time = Date.parse('2026-12-12T23:59:59.999+05:30');
  assert.equal((await read()).drives.length, 1);
  time++;
  assert.deepEqual(await read(), { status: 'ok', source: 'gemini', drives: [] });
  assert.equal(calls, 3);
  assert.deepEqual(unexpected, []);
});

test('an employer cutoff survives a board outage and expires within the cached day', async () => {
  const store = localSearchStore();
  const first = Date.parse('2026-12-10T12:00:00+05:30');
  let time = first;
  let online = true;
  const start = () => createPlacementFeed({ store, now: () => time, sources: [['Lever', 'example', 'Example']],
    fetchJobs: async () => {
      if (!online) throw Error('offline');
      return Response.json([{ text: 'Software Engineer I', categories: { location: 'Pune' },
        applyUrl: 'https://example.org/apply/1', description: '<p>Application deadline: Dec 11, 2026</p>' }]);
    }
  });
  assert.equal((await start()()).drives[0].deadline, 'Dec 11, 2026');
  online = false;
  time += DAY;
  assert.equal((await start()()).drives.length, 1);
  time = Date.parse('2026-12-12T00:00:00+05:30');
  assert.deepEqual((await start()()).drives, []);
});
