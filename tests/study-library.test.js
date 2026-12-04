const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { createLibrary, diskStore, SOURCE } = require('../server/study-library');

test('refresh discovers chapters, serves PDFs, updates in place, and keeps the last good copy on failure', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'elevate-library-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  let edition = 1;
  let changed = true;
  const store = diskStore(dir);
  let index = '<a href="book/01-recursion.pdf">Recursion</a><a href="book/01-recursion.pdf">Recursion</a>';
  const library = createLibrary(store, async (url, options) => {
    if (url === SOURCE) return new Response(index);
    if (!changed) {
      assert.equal(options.headers['If-None-Match'], '"1"');
      return new Response(null, { status: 304 });
    }
    return new Response(edition === 3 ? 'upstream error' : '%PDF-' + edition, { headers: { etag: '"' + edition + '"' } });
  });
  await Promise.all([library.sync(), library.sync()]);
  const [chapter] = await store.list();
  assert.equal(chapter.title, 'Recursion');
  changed = false;
  await library.sync();
  assert.equal((await store.list())[0].updatedAt, chapter.updatedAt);
  edition = 2;
  changed = true;
  index += '<a href="book/02-graphs.pdf">Graphs</a>';
  await library.sync();
  const lastSuccess = await store.checked();
  edition = 3;
  await assert.rejects(library.sync(), /Invalid PDF/);
  assert.equal(await store.checked(), lastSuccess);
  assert.equal((await diskStore(dir).list()).length, 2);

  const app = express();
  app.use('/api/study-library', library.router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/study-library';
  const list = await (await fetch(base)).json();
  assert.equal(list.documents[0].id, chapter._id);
  assert.deepEqual(list.documents.map(item => item.title), ['Recursion', 'Graphs']);
  assert.equal(list.failed, true);
  for (const [query, disposition] of [['', 'inline'], ['?download=1', 'attachment']]) {
    const pdf = await fetch(base + '/' + chapter._id + '/pdf' + query);
    assert.equal(pdf.headers.get('content-type'), 'application/pdf');
    assert.ok(pdf.headers.get('content-disposition').startsWith(disposition));
    assert.equal(await pdf.text(), '%PDF-2');
  }
  assert.equal((await fetch(base + '/missing/pdf')).status, 404);
});
