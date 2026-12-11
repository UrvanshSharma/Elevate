const fs = require('node:fs/promises');
const mongoose = require('mongoose');

const DAY = 24 * 60 * 60 * 1000;

// Production instances share the same reservation, including across deploys.
function mongoSearchStore(feedId = 'india-2026') {
  const collection = mongoose.connection.collection('placementSearches');
  return {
    read: () => collection.findOne({ _id: feedId }),
    async reserve(now) {
      try {
        await collection.updateOne({ _id: feedId, nextCheck: { $lte: now } },
          { $set: { nextCheck: now + DAY } }, { upsert: true });
        return true;
      } catch (error) {
        // An unexpired document already owns this feed's unique ID.
        if (error.code === 11000) return false;
        throw error;
      }
    },
    save: (now, outcome) => collection.updateOne({ _id: feedId, nextCheck: now + DAY }, { $set: outcome })
  };
}

// Local development runs a single server. Save its daily window across restarts.
function localSearchStore(filename) {
  let snapshot;
  async function read() {
    if (filename && !snapshot) {
      try { snapshot = JSON.parse(await fs.readFile(filename, 'utf8')); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    return snapshot;
  }
  async function write(value) {
    if (filename) {
      await fs.writeFile(filename + '.tmp', JSON.stringify(value));
      await fs.rename(filename + '.tmp', filename);
    }
    snapshot = value;
  }
  return {
    read,
    async reserve(now) {
      if ((await read())?.nextCheck > now) return false;
      await write({ ...snapshot, nextCheck: now + DAY });
      return true;
    },
    save: (now, outcome) => write({ nextCheck: now + DAY, ...outcome })
  };
}

function dailySearch(store, search, now = Date.now) {
  let pending;
  async function run(key, canRefresh) {
    const time = now();
    const saved = await store.read();
    if (saved?.nextCheck > time) return saved;
    if (!canRefresh) return saved ? { ...saved, warning: 'Placement search is temporarily unavailable.' } : null;
    if (!await store.reserve(time)) return store.read();
    const outcome = await search(key, saved, time);
    await store.save(time, outcome);
    return outcome;
  }
  return (key, canRefresh = Boolean(key)) => {
    if (!canRefresh) return pending || run(key, false);
    pending ??= run(key, true).finally(() => { pending = null; });
    return pending;
  };
}

module.exports = { DAY, dailySearch, mongoSearchStore, localSearchStore };
