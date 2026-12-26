import { SlashCommandBuilder } from 'discord.js';
export const data=new SlashCommandBuilder().setName('choose').setDescription('Choose between options').addStringOption(o=>o.setName('options').setDescription('Separate options with commas').setRequired(true));
export async function execute(i){const choices=i.options.getString('options').split(',').map(x=>x.trim()).filter(Boolean);if(choices.length<2)return i.reply({content:'Give me at least two comma-separated options.',ephemeral:true});await i.reply("🎯 I choose: **"+choices[Math.floor(Math.random()*choices.length)]+"**");}
