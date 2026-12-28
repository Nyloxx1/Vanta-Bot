import * as c0 from './balance.js';
import * as c1 from './daily.js';
import * as c2 from './work.js';
import * as c3 from './pay.js';
import * as c4 from './shop.js';
import * as c5 from './buy.js';
import * as c6 from './inventory.js';
import * as c7 from './pet.js';
import * as c8 from './history.js';
import { createCommandGroup, executeGrouped, collectHandlers } from '../lib/command-groups.js';
const entries = {
  balance: c0,
  daily: c1,
  work: c2,
  pay: c3,
  shop: c4,
  buy: c5,
  inventory: c6,
  pet: c7,
  history: c8
};
export const data = createCommandGroup('economy', 'Manage coins, rewards, shops, inventory and pets.', Object.entries(entries));
export const isCommandGroup = true;
export const internalHandlers = collectHandlers(entries);
export async function execute(interaction, client) {
  return executeGrouped(interaction, client, entries);
}
