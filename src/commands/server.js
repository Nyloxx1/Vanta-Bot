import * as info from './serverinfo.js';
import * as health from './serverhealth.js';
import * as autorole from './autorole.js';
import * as setlogs from './setlogs.js';
import * as setwelcome from './setwelcome.js';
import * as setsuggestions from './setsuggestions.js';
import * as setbirthdays from './setbirthdays.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = { info, health, autorole, setlogs, setwelcome, setsuggestions, setbirthdays };
export const data = createCommandGroup('server', 'Manage server information, roles, onboarding and utilities.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) { return executeGrouped(interaction, client, entries); }
