import * as announce from './announce.js';
import * as birthday from './birthday.js';
import * as remind from './remind.js';
import * as suggest from './suggest.js';
import * as poll from './poll.js';
import * as giveaway from './giveaway.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = { announce, birthday, remind, suggest, poll, giveaway };
export const data = createCommandGroup('community', 'Run announcements, reminders, polls, giveaways and member community tools.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) { return executeGrouped(interaction, client, entries); }
