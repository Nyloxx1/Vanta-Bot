import { SlashCommandBuilder } from 'discord.js';
import { purchaseItem } from '../lib/store.js';
import { ITEMS } from './shop.js';
export const data=new SlashCommandBuilder().setName('buy').setDescription('Buy an item from the VANTA shop').addStringOption(o=>o.setName('item').setDescription('Item ID shown in shop').setRequired(true).addChoices(...ITEMS.map(x=>({name:x.name,value:x.id}))));
export async function execute(i){const item=ITEMS.find(x=>x.id===i.options.getString('item'));if(!item)return i.reply({content:'That shop item is no longer available.',ephemeral:true});try{const result=await purchaseItem(i.guildId,i.user.id,item.id,item.price);await i.reply('Purchased **'+item.name+'** for '+item.price.toLocaleString()+' V-Coins. Remaining balance: **'+result.balance.toLocaleString()+'**.');}catch(e){await i.reply({content:e.message,ephemeral:true});}}
