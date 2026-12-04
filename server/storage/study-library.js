const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const mongoose = require('mongoose');

const StudyDocument = mongoose.model('StudyDocument', new mongoose.Schema({
  _id: String, title: String, sourceUrl: String, hash: String, updatedAt: Date,
  etag: String, modified: String, bytes: { type: Buffer, select: false }
}));
const LibraryState = mongoose.model('LibraryState', new mongoose.Schema({ _id: String, lastSuccess: Date }));

function mongoStore() {
  return {
    list: () => StudyDocument.find().sort({ sourceUrl: 1 }).lean(),
    async read(id) { return StudyDocument.findById(id).select('title +bytes'); },
    async save(meta, bytes) {
      await StudyDocument.updateOne({ _id: meta._id }, { $set: { ...meta, ...(bytes && { bytes }) } }, { upsert: true });
    },
    async checked() { return (await LibraryState.findById('chapters').lean())?.lastSuccess; },
    async mark(date) { await LibraryState.updateOne({ _id: 'chapters' }, { lastSuccess: date }, { upsert: true }); }
  };
}

// The single-process demo also keeps its library across restarts when MongoDB is unavailable.
function diskStore(dir) {
  async function readJson(name, fallback) {
    try { return JSON.parse(await fs.readFile(path.join(dir, name), 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
  }
  async function atomic(name, value) {
    await fs.mkdir(dir, { recursive: true });
    const target = path.join(dir, name);
    const temp = target + '.' + crypto.randomUUID() + '.tmp';
    await fs.writeFile(temp, value);
    try { await fs.rename(temp, target); } finally { await fs.rm(temp, { force: true }); }
  }
  return {
    async list() {
      let files;
      try { files = await fs.readdir(dir); } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
      const records = files.filter(name => /^[a-f0-9]{64}\.json$/.test(name));
      return Promise.all(records.map(name => readJson(name, null)));
    },
    async read(id) {
      const meta = await readJson(id + '.json', null);
      return meta && { title: meta.title, bytes: await fs.readFile(path.join(dir, meta.hash + '.pdf')) };
    },
    async save(meta, bytes) {
      if (bytes) await atomic(meta.hash + '.pdf', bytes);
      await atomic(meta._id + '.json', JSON.stringify(meta));
    },
    checked: () => readJson('checked.json', null),
    mark: date => atomic('checked.json', JSON.stringify(date))
  };
}

module.exports = { diskStore, mongoStore };
