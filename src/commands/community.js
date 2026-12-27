import * as c0 from './announce.js';
import * as c1 from './birthday.js';
import * as c2 from './remind.js';
import * as c3 from './suggest.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = {
  announce: c0,
  birthday: c1,
  remind: c2,
  suggest: c3
};
export const data = createCommandGroup('community', 'Run announcements, reminders and member community tools.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) {
  return executeGrouped(interaction, client, entries);
}
