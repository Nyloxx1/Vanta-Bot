import * as rank from './rank.js';
import * as leaderboard from './leaderboard.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = { rank, leaderboard };
export const data = createCommandGroup('levels', 'View member ranks and progression.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) { return executeGrouped(interaction, client, entries); }
