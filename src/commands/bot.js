import * as c0 from './ping.js';
import * as c1 from './botinfo.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = {
  ping: c0,
  info: c1
};
export const data = createCommandGroup('bot', 'Check VANTA status and bot information.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) {
  return executeGrouped(interaction, client, entries);
}
