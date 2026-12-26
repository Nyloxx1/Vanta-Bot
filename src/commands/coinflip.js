import { SlashCommandBuilder } from 'discord.js';
export const data=new SlashCommandBuilder().setName('coinflip').setDescription('Flip a coin');
export async function execute(i){await i.reply(Math.random()<.5?'🪙 Heads!':'🪙 Tails!');}
