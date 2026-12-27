import * as c0 from './automod.js';
import * as c1 from './filterword.js';
import * as c2 from './raidprotection.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = {
  automod: c0,
  filterword: c1,
  raidprotection: c2
};
export const data = createCommandGroup('security', 'Configure VANTA security tools.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) {
  return executeGrouped(interaction, client, entries);
}
