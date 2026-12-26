import { SlashCommandBuilder } from 'discord.js';
const beats={rock:'scissors',paper:'rock',scissors:'paper'};
export const data=new SlashCommandBuilder().setName('rps').setDescription('Play rock paper scissors').addStringOption(o=>o.setName('choice').setDescription('Your move').setRequired(true).addChoices({name:'Rock',value:'rock'},{name:'Paper',value:'paper'},{name:'Scissors',value:'scissors'}));
export async function execute(i){const p=i.options.getString('choice'),b=Object.keys(beats)[Math.floor(Math.random()*3)],result=p===b?'It’s a draw!':beats[p]===b?'You win!':'I win!';await i.reply("You: **"+p+"** · VANTA: **"+b+"**\n"+result);}
