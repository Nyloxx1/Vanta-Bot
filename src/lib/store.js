import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const file = new URL('../../data/store.json', import.meta.url);
let state = { warnings: {}, cases: [] };
let writeQueue = Promise.resolve();

export async function loadStore() {
  try {
    state = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await saveStore();
  }
}
export function getWarnings(guildId, userId) {
  return state.warnings[`${guildId}:${userId}`] ?? [];
}
export async function addWarning(entry) {
  const key = `${entry.guildId}:${entry.userId}`;
  state.warnings[key] ??= [];
  state.warnings[key].push(entry);
  state.cases.push({ ...entry, type: 'WARN' });
  await saveStore();
  return state.warnings[key].length;
}
export async function addCase(entry) {
  state.cases.push(entry);
  await saveStore();
}
export function getCases(guildId, userId) {
  return state.cases.filter((item) => item.guildId === guildId && (!userId || item.userId === userId));
}
async function saveStore() {
  const target = new URL(file);
  await mkdir(dirname(target.pathname), { recursive: true });
  const temp = new URL('../../data/store.tmp', import.meta.url);
  writeQueue = writeQueue.then(async () => {
    await writeFile(temp, JSON.stringify(state, null, 2), 'utf8');
    await rename(temp, target);
  });
  return writeQueue;
}
