import * as automod from './automod.js';
import * as filterword from './filterword.js';
import * as antinuke from './antinuke.js';
import * as massmention from './massmention.js';
import * as threatmonitor from './threatmonitor.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = { automod, filterword, antinuke, massmention, threatmonitor };
export const data = createCommandGroup('security', 'Configure VANTA security tools.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) { return executeGrouped(interaction, client, entries); }
