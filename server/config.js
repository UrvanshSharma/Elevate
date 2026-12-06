const { randomBytes, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const configuredSecret = process.env.JWT_SECRET?.trim();
const templateSecrets = ['YOUR_JWT_SECRET', 'elevate_jwt_secret_2026_super_secure_key'];

function localSigningSecret() {
  const file = path.join(ROOT, '.elevate-session-key');
  try { return fs.readFileSync(file, 'utf8').trim(); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  // Publish a complete key exactly once, even when two servers start together.
  const temp = file + '.' + randomUUID();
  fs.writeFileSync(temp, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  try { fs.linkSync(temp, file); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  finally { fs.unlinkSync(temp); }
  return fs.readFileSync(file, 'utf8').trim();
}

const hasSigningSecret = configuredSecret && !templateSecrets.includes(configuredSecret);
if (process.env.NODE_ENV === 'production' && !hasSigningSecret) {
  throw new Error('Set JWT_SECRET for the production service.');
}
const JWT_SECRET = hasSigningSecret ? configuredSecret : localSigningSecret();

function resolveMongoUri() {
  const uri = process.env.MONGODB_URI?.trim();
  return uri && !uri.includes('YOUR_MONGODB_URI') ? uri : 'mongodb://127.0.0.1:27017/elevate';
}

module.exports = { ROOT, JWT_SECRET, resolveMongoUri };
