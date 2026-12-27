import * as c0 from './ban.js';
import * as c1 from './kick.js';
import * as c2 from './warn.js';
import * as c3 from './timeout.js';
import * as c4 from './untimeout.js';
import * as c5 from './clearwarnings.js';
import * as c6 from './warnings.js';
import * as c7 from './modlogs.js';
import * as c8 from './purge.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = {
  ban: c0,
  kick: c1,
  warn: c2,
  timeout: c3,
  untimeout: c4,
  clearwarnings: c5,
  warnings: c6,
  modlogs: c7,
  purge: c8
};
export const data = createCommandGroup('moderation', 'Manage warnings, punishments and moderation records.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) {
  return executeGrouped(interaction, client, entries);
}
