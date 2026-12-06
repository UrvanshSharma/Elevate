const crypto = require('node:crypto');
const express = require('express');
const cheerio = require('cheerio');
const { diskStore, mongoStore } = require('./storage/study-library');
const { readBounded } = require('./read-response');

const SOURCE = 'https://jeffe.cs.illinois.edu/teaching/algorithms/';
const REFRESH_INTERVAL = 24 * 60 * 60 * 1000;
const RETRY_DELAY = 15 * 60 * 1000;
const digest = value => crypto.createHash('sha256').update(value).digest('hex');

function discoverChapters(html) {
  const $ = cheerio.load(html);
  const chapters = new Map();
  const base = new URL('book/', SOURCE);
  for (const anchor of $('a[href]').toArray()) {
    const href = $(anchor).attr('href');
    let url;
    try { url = new URL(href, SOURCE); } catch { continue; }
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) continue;
    if (!/^\d+[-_][^/]+\.pdf$/i.test(url.pathname.slice(base.pathname.length))) continue;
    const title = $(anchor).text().replace(/\s+/g, ' ').trim();
    if (title) chapters.set(url.href, { _id: digest(url.href), sourceUrl: url.href, title });
  }
  if (!chapters.size) throw new Error('No textbook chapters found on the collection page.');
  return [...chapters.values()];
}

function createLibrary(store, request = fetch) {
  let refreshInProgress;
  let failed = false;
  async function refresh() {
    const get = (url, headers) => request(url, { headers, redirect: 'error', signal: AbortSignal.timeout(45000) });
    const index = await readBounded(await get(SOURCE), 2_000_000);
    const chapters = discoverChapters(index.toString('utf8'));
    const saved = new Map((await store.list()).map(item => [item._id, item]));
    const failures = [];
    for (const chapter of chapters) {
      const previous = saved.get(chapter._id);
      const headers = {};
      if (previous?.etag) headers['If-None-Match'] = previous.etag;
      if (previous?.modified) headers['If-Modified-Since'] = previous.modified;
      try {
        const response = await get(chapter.sourceUrl, headers);
        if (response.status === 304 && previous) {
          if (previous.title !== chapter.title) await store.save({ ...previous, title: chapter.title });
          continue;
        }
        const bytes = await readBounded(response, 14_000_000);
        if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error('Invalid PDF');
        const hash = digest(bytes);
        const changed = hash !== previous?.hash;
        await store.save({ ...chapter, hash,
          updatedAt: changed ? new Date() : previous.updatedAt,
          etag: response.headers.get('etag'), modified: response.headers.get('last-modified')
        }, changed ? bytes : undefined);
      } catch (error) { failures.push(chapter.title + ' (' + error.message + ')'); }
    }
    if (failures.length) throw new Error('Could not refresh ' + failures.join(', '));
    await store.mark(new Date());
  }
  function sync() {
    if (!refreshInProgress) {
      refreshInProgress = refresh().then(() => { failed = false; }, error => { failed = true; throw error; })
        .finally(() => { refreshInProgress = null; });
    }
    return refreshInProgress;
  }
  function start() {
    let timer, stopped = false;
    async function checkForUpdates() {
      let delay = RETRY_DELAY;
      try {
        const last = await store.checked();
        const due = last ? new Date(last).getTime() + REFRESH_INTERVAL - Date.now() : 0;
        if (due <= 0) await sync();
        delay = due > 0 ? due : REFRESH_INTERVAL;
      } catch (error) { console.warn('Study library will retry:', error.message); }
      if (!stopped) { timer = setTimeout(checkForUpdates, delay); timer.unref(); }
    }
    checkForUpdates();
    return () => { stopped = true; clearTimeout(timer); };
  }
  const router = express.Router();
  router.get('/', async (req, res) => {
    const [items, lastSuccess] = await Promise.all([store.list(), store.checked()]);
    res.set('Cache-Control', 'no-store').json({ lastSuccess: lastSuccess || null, refreshing: Boolean(refreshInProgress), failed,
      documents: items.sort((a,b) => a.sourceUrl.localeCompare(b.sourceUrl)).map(item => ({
        id: item._id, title: item.title, updatedAt: item.updatedAt, sourceUrl: item.sourceUrl
      }))
    });
  });
  router.get('/:id/pdf', async (req, res) => {
    if (!/^[a-f0-9]{64}$/.test(req.params.id)) return res.sendStatus(404);
    const document = await store.read(req.params.id);
    if (!document?.bytes) return res.sendStatus(404);
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    const filename = document.title.replace(/[^a-z0-9 -]/gi, '').trim().slice(0, 100) || 'Study chapter';
    res.set({ 'Content-Type': 'application/pdf', 'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': disposition + '; filename="' + filename + '.pdf"' }).send(document.bytes);
  });
  return { router, sync, start };
}

module.exports = { createLibrary, discoverChapters, diskStore, mongoStore, SOURCE };
