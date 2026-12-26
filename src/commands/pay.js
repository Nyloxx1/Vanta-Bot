import { SlashCommandBuilder } from 'discord.js';
import { transferCoins } from '../lib/store.js';
export const data=new SlashCommandBuilder().setName('pay').setDescription('Send V-Coins to another member').addUserOption(o=>o.setName('user').setDescription('Recipient').setRequired(true)).addIntegerOption(o=>o.setName('amount').setDescription('Amount').setMinValue(1).setRequired(true));
export async function execute(i){try{const u=i.options.getUser('user'),n=i.options.getInteger('amount');await transferCoins(i.guildId,i.user.id,u.id,n);await i.reply("Transferred **"+n.toLocaleString()+" V-Coins** to "+u+".");}catch(e){await i.reply({content:e.message,ephemeral:true});}}
