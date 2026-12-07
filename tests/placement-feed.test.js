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
