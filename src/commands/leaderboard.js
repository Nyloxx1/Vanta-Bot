import { SlashCommandBuilder } from 'discord.js';
import { getAccount } from '../lib/store.js';
export const data=new SlashCommandBuilder().setName('leaderboard').setDescription('View the server V-Coin leaderboard');
export async function execute(i){const members=await i.guild.members.fetch();const rows=members.filter(m=>!m.user.bot).map(m=>({name:m.user.username,coins:getAccount(i.guildId,m.id).coins})).sort((a,b)=>b.coins-a.coins).slice(0,10);await i.reply("🏆 **VANTA Wallet leaderboard**\n"+(rows.map((x,n)=>(n+1)+". **"+x.name+"** — "+x.coins.toLocaleString()+" V-Coins").join("\n")||"No entries yet."));}
