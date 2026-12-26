import { SlashCommandBuilder } from 'discord.js';
export const data=new SlashCommandBuilder().setName('dice').setDescription('Roll a six-sided die');
export async function execute(i){await i.reply("🎲 You rolled **"+(1+Math.floor(Math.random()*6))+"**.");}
