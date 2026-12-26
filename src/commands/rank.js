import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getXp } from '../lib/store.js';
export const data=new SlashCommandBuilder().setName('rank').setDescription('View your XP and level').addUserOption(o=>o.setName('user').setDescription('Member to check'));
export async function execute(i){const u=i.options.getUser('user')||i.user,x=getXp(i.guildId,u.id),next=(x.level+1)**2*100;await i.reply({embeds:[new EmbedBuilder().setColor(0x8b5cf6).setTitle(u.username+"'s rank").setDescription("**Level "+x.level+"**\n"+x.xp.toLocaleString()+" XP total\n"+Math.max(0,next-x.xp)+" XP to next level")]});}
