const express = require('express');
const path = require('node:path');
const { ROOT } = require('./config');
const { isDbConnected } = require('./db');
const { createLibrary, diskStore } = require('./study-library');
const { createInterviewFeed } = require('./interview-feed');
const { createDriveRouter } = require('./routes/drives');
const { localSearchStore } = require('./storage/placement-search');

function createApp(library = createLibrary(diskStore(path.join(ROOT, '.study-library'))), searchStore = localSearchStore(), employerStore = localSearchStore()) {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  const client = path.join(ROOT, 'client');
  for (const folder of ['js', 'css']) {
    app.use('/' + folder, express.static(path.join(client, folder), { index: false }));
  }
  app.use('/dist', express.static(path.join(ROOT, 'dist'), { index: false }));
  app.get(['/', '/index.html', '/dashboard', '/dashboard/{*path}'], (req, res) => {
    res.sendFile(path.join(client, 'index.html'));
  });
  app.get('/api/health', (req, res) => {
    const ready = process.env.NODE_ENV !== 'production' || isDbConnected();
    res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
  });
  app.use('/api/study-library', library.router);
  const getInterviews = createInterviewFeed();
  app.get('/api/interviews', async (req, res) => {
    const feed = await getInterviews();
    res.set('Cache-Control', 'no-store').status(feed.lastSuccess ? 200 : 503).json(feed);
  });
  app.use('/api', require('./routes/accounts'), require('./routes/resumes'), createDriveRouter(searchStore, employerStore));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Choose a résumé smaller than 10 MB.' });
    const status = error.status || (error.name === 'MulterError' ? 400 : 500);
    return res.status(status).json({ error: status >= 500 ? 'Unable to complete the request.' : 'Invalid request.' });
  });
  return app;
}

module.exports = { createApp };
