import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getAccount } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('balance').setDescription('Check your VANTA wallet').addUserOption(o=>o.setName('user').setDescription('Member to check'));
export async function execute(i){const u=i.options.getUser('user')||i.user;const a=getAccount(i.guildId,u.id);await i.reply({embeds:[new EmbedBuilder().setColor(0x8b5cf6).setTitle(u.username+"'s wallet").setDescription("**◈ "+a.coins.toLocaleString()+" V-Coins**")]});}
