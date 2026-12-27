import * as c0 from './serverinfo.js';
import * as c1 from './serverhealth.js';
import * as c2 from './autorole.js';
import * as c3 from './selfroles.js';
import * as c4 from './setlogs.js';
import * as c5 from './setwelcome.js';
import * as c6 from './setsuggestions.js';
import * as c7 from './setbirthdays.js';
import * as c8 from './tempvoice.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = {
  info: c0,
  health: c1,
  autorole: c2,
  selfroles: c3,
  setlogs: c4,
  setwelcome: c5,
  setsuggestions: c6,
  setbirthdays: c7,
  tempvoice: c8
};
export const data = createCommandGroup('server', 'Manage server information, roles, onboarding and utilities.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) {
  return executeGrouped(interaction, client, entries);
}
