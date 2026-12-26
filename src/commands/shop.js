import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
export const ITEMS=[{id:'void_crystal',name:'Void Crystal',price:100,rarity:'Common'},{id:'neon_token',name:'Neon Token',price:250,rarity:'Uncommon'},{id:'shadow_fragment',name:'Shadow Fragment',price:500,rarity:'Rare'},{id:'phantom_mask',name:'Phantom Mask',price:1200,rarity:'Epic'},{id:'vanta_core',name:'VANTA Core',price:3000,rarity:'Legendary'}];
export const data=new SlashCommandBuilder().setName('shop').setDescription('Browse the VANTA item shop');
export async function execute(i){await i.reply({embeds:[new EmbedBuilder().setColor(0x8b5cf6).setTitle('VANTA Exchange').setDescription(ITEMS.map(x=>"**"+x.name+"** · "+x.rarity+"\n◈ "+x.price+" V-Coins · "+x.id).join("\n\n"))]});}
