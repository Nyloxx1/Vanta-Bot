import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../../data/store.json', import.meta.url));
const temp = fileURLToPath(new URL('../../data/store.tmp', import.meta.url));
let state = { warnings: {}, cases: [], settings: {} };
let writeQueue = Promise.resolve();

export async function loadStore() {
  await mkdir(dirname(file), { recursive: true });
  try {
    state = JSON.parse(await readFile(file, 'utf8'));
    state.warnings ??= {};
    state.cases ??= [];
    state.settings ??= {};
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
export async function clearWarnings(guildId, userId) {
  const key = `${guildId}:${userId}`;
  const count = state.warnings[key]?.length ?? 0;
  delete state.warnings[key];
  await saveStore();
  return count;
}
export async function addCase(entry) {
  state.cases.push(entry);
  await saveStore();
}
export function getCases(guildId, userId) {
  return state.cases.filter((item) => item.guildId === guildId && (!userId || item.userId === userId));
}
export function getGuildSettings(guildId) {
  state.settings[guildId] ??= { automod: { enabled: false, blockInvites: false, maxMentions: 5, maxMessages: 6, windowSeconds: 8, blockedWords: [] }, logChannelId: null, welcomeChannelId: null, suggestionsChannelId: null, welcomeMessage: 'Welcome {user} to **{server}**!' };
  return state.settings[guildId];
}
export async function updateGuildSettings(guildId, patch) {
  const current = getGuildSettings(guildId);
  state.settings[guildId] = { ...current, ...patch, automod: { ...current.automod, ...(patch.automod ?? {}) } };
  await saveStore();
  return state.settings[guildId];
}
async function saveStore() {
  writeQueue = writeQueue.then(async () => {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(temp, JSON.stringify(state, null, 2), 'utf8');
    await rename(temp, file);
  });
  return writeQueue;
}
