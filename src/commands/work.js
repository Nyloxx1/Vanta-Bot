import { SlashCommandBuilder } from 'discord.js';
import { claimTimedReward, recordQuestProgress } from '../lib/store.js';
const jobs=['helped a neighbour','tested a game','delivered a package','cleaned a digital arcade','found a bug bounty'];
export const data=new SlashCommandBuilder().setName('work').setDescription('Do a small job for V-Coins');
export async function execute(i){const earned=80+Math.floor(Math.random()*121),result=await claimTimedReward(i.guildId,i.user.id,'lastWork',3600000,earned);if(!result.claimed)return i.reply({content:'You can work again in '+Math.ceil(result.remaining/60000)+' minute(s).',ephemeral:true});await recordQuestProgress(i.guildId,i.user.id,'work_claim');await i.reply('🛠️ You '+jobs[Math.floor(Math.random()*jobs.length)]+' and earned **'+earned+' V-Coins**!');}
