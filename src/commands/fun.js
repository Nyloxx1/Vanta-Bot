import * as c0 from './coinflip.js';
import * as c1 from './dice.js';
import * as c2 from './choose.js';
import * as c3 from './rps.js';
import * as c4 from './say.js';
import * as c5 from './avatar.js';
import * as c6 from './userinfo.js';
import * as c7 from './embedbuilder.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = {
  coinflip: c0,
  dice: c1,
  choose: c2,
  rps: c3,
  say: c4,
  avatar: c5,
  userinfo: c6,
  embedbuilder: c7
};
export const data = createCommandGroup('fun', 'Play games and use VANTA entertainment tools.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) {
  return executeGrouped(interaction, client, entries);
}
