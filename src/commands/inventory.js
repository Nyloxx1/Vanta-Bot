import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getAccount } from '../lib/store.js';
import { ITEMS } from './shop.js';
export const data=new SlashCommandBuilder().setName('inventory').setDescription('View collected items').addUserOption(o=>o.setName('user').setDescription('Member to inspect'));
export async function execute(i){const u=i.options.getUser('user')||i.user,a=getAccount(i.guildId,u.id),lines=Object.entries(a.inventory).filter(([,n])=>n>0).map(([id,n])=>{const x=ITEMS.find(v=>v.id===id);return "**"+(x?.name||id)+"** × "+n;});await i.reply({embeds:[new EmbedBuilder().setColor(0x8b5cf6).setTitle(u.username+"'s inventory").setDescription(lines.join("\n")||"Your inventory is empty. Visit /shop to get started.")]});}
