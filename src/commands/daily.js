import { SlashCommandBuilder } from 'discord.js';
import { claimTimedReward, recordQuestProgress } from '../lib/store.js';
export const data=new SlashCommandBuilder().setName('daily').setDescription('Claim your daily V-Coins');
export async function execute(i){const result=await claimTimedReward(i.guildId,i.user.id,'lastDaily',86400000,250);if(!result.claimed)return i.reply({content:'Come back in '+Math.ceil(result.remaining/3600000)+' hour(s) to claim your daily reward.',ephemeral:true});await recordQuestProgress(i.guildId,i.user.id,'daily_claim');await i.reply('☀️ Daily reward claimed: **250 V-Coins**! Your balance is **'+result.balance.toLocaleString()+'**.');}
