import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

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
  ...(await files('tests')),
];
let failed = false;
for (const file of targets) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) failed = true;
}
if (failed) process.exit(1);
const commandFiles = (await readdir('src/commands')).filter(file => file.endsWith('.js')).sort();
const names = new Set();
for (const file of commandFiles) {
  try {
    const command = await import(pathToFileURL(resolve('src/commands', file)).href);
    if (!command.data?.name || typeof command.execute !== 'function' || typeof command.data.toJSON !== 'function') {
      throw new Error('Command must export data with a name and an execute function.');
    }
    if (names.has(command.data.name)) throw new Error('Duplicate slash-command name: /' + command.data.name);
    JSON.stringify(command.data.toJSON());
    names.add(command.data.name);
  } catch (error) {
    console.error('Command validation failed for ' + file + ':', error);
    failed = true;
  }
}
if (failed) process.exit(1);
console.log('Syntax check passed for ' + targets.length + ' JavaScript files; validated ' + names.size + ' slash commands.');
