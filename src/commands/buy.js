import { SlashCommandBuilder } from 'discord.js';
import { changeCoins, addItem } from '../lib/store.js';
import { ITEMS } from './shop.js';
export const data=new SlashCommandBuilder().setName('buy').setDescription('Buy an item from the VANTA shop').addStringOption(o=>o.setName('item').setDescription('Item ID shown in shop').setRequired(true).addChoices(...ITEMS.map(x=>({name:x.name,value:x.id}))));
export async function execute(i){const item=ITEMS.find(x=>x.id===i.options.getString('item'));try{await changeCoins(i.guildId,i.user.id,-item.price);await addItem(i.guildId,i.user.id,item.id);await i.reply("Purchased **"+item.name+"** for "+item.price+" V-Coins.");}catch(e){await i.reply({content:e.message,ephemeral:true});}}
