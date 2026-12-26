import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

async function files(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await files(path));
    else if (path.endsWith('.js') && !path.endsWith('.jsx')) out.push(path);
  }
  return out;
}

const targets = [
  ...(await files('src')),
  ...(await files('scripts')),
  ...(await files('dashboard')),
];
let failed = false;
for (const file of targets) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) failed = true;
}
if (failed) process.exit(1);
console.log('Syntax check passed for ' + targets.length + ' JavaScript files.');
