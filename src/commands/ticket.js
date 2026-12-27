import * as open from './ticket-open.js';
import * as close from './ticket-close.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = { open, close };
export const data = createCommandGroup('ticket', 'Open and manage private support tickets.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) {
  return executeGrouped(interaction, client, entries);
}
