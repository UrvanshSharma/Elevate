const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const files = ['server.js', 'vite.config.mjs'];
for (const dir of ['client', 'server', 'scripts', 'tests']) {
  for (const name of fs.readdirSync(path.join(root, dir), { recursive: true })) {
    if (/\.m?js$/.test(name)) files.push(path.join(dir, name));
  }
}
for (const file of files) {
  const { status } = spawnSync(process.execPath, ['--check', file], { cwd: root, stdio: 'inherit' });
  if (status !== 0) process.exit(1);
}
console.log('Syntax checked ' + files.length + ' JavaScript files.');
