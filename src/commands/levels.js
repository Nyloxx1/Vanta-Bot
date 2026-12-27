import * as c0 from './rank.js';
import * as c1 from './levelconfig.js';
import * as c2 from './leaderboard.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = {
  rank: c0,
  levelconfig: c1,
  leaderboard: c2
};
export const data = createCommandGroup('levels', 'View and configure member progression.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) {
  return executeGrouped(interaction, client, entries);
}
