const path = require('node:path');
const { ROOT } = require('./server/config');
const { createApp } = require('./server/app');
const { connectDb } = require('./server/db');
const { createLibrary, mongoStore, diskStore } = require('./server/study-library');

async function start() {
  const connection = await connectDb();
  if (!connection && process.env.NODE_ENV === 'production') {
    throw new Error('Could not connect to the production database. Check MONGODB_URI and database network access.');
  }
  const store = connection ? mongoStore() : diskStore(path.join(ROOT, '.study-library'));
  const library = createLibrary(store);
  const port = process.env.PORT || 3000;
  const server = createApp(library).listen(port, () => {
    const stopRefresh = library.start();
    server.once('close', stopRefresh);
    console.log('Elevate is running at http://localhost:' + port);
  });
}

if (require.main === module) {
  start().catch(error => { console.error(error.message); process.exitCode = 1; });
} else {
  module.exports = createApp();
}
