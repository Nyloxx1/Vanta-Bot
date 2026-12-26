import { SlashCommandBuilder } from 'discord.js';
import { getAccount, changeCoins } from '../lib/store.js';
export const data=new SlashCommandBuilder().setName('daily').setDescription('Claim your daily V-Coins');
export async function execute(i){const a=getAccount(i.guildId,i.user.id),now=Date.now(),wait=86400000-(now-a.lastDaily);if(wait>0)return i.reply({content:"Come back in "+Math.ceil(wait/3600000)+" hour(s).",ephemeral:true});a.lastDaily=now;await changeCoins(i.guildId,i.user.id,250);await i.reply("☀️ Daily reward claimed: **250 V-Coins**!");}
