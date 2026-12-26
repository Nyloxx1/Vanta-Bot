import { SlashCommandBuilder } from 'discord.js';
import { getAccount, changeCoins } from '../lib/store.js';
const jobs=['helped a neighbour','tested a game','delivered a package','cleaned a digital arcade','found a bug bounty'];
export const data=new SlashCommandBuilder().setName('work').setDescription('Do a small job for V-Coins');
export async function execute(i){const a=getAccount(i.guildId,i.user.id),now=Date.now(),wait=3600000-(now-a.lastWork);if(wait>0)return i.reply({content:"You can work again in "+Math.ceil(wait/60000)+" minute(s).",ephemeral:true});a.lastWork=now;const earned=80+Math.floor(Math.random()*121);await changeCoins(i.guildId,i.user.id,earned);await i.reply("🛠️ You "+jobs[Math.floor(Math.random()*jobs.length)]+" and earned **"+earned+" V-Coins**!");}
