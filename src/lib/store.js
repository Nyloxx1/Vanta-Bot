import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../../data/store.json', import.meta.url));
const temp = fileURLToPath(new URL('../../data/store.tmp', import.meta.url));
let state = { warnings: {}, cases: [] };
let writeQueue = Promise.resolve();

export async function loadStore() {
  await mkdir(dirname(file), { recursive: true });
  try {
    state = JSON.parse(await readFile(file, 'utf8'));
    state.warnings ??= {};
    state.cases ??= [];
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
export async function clearWarnings(guildId, userId) {\n  const key = `${guildId}:${userId}`;\n  const count = state.warnings[key]?.length ?? 0;\n  delete state.warnings[key];\n  await saveStore();\n  return count;\n}\nexport async function addCase(entry) {
  state.cases.push(entry);
  await saveStore();
}
export function getCases(guildId, userId) {
  return state.cases.filter((item) => item.guildId === guildId && (!userId || item.userId === userId));
}
async function saveStore() {
  writeQueue = writeQueue.then(async () => {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(temp, JSON.stringify(state, null, 2), 'utf8');
    await rename(temp, file);
  });
  return writeQueue;
}
