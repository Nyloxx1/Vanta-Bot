import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
const drafts=new Map();
export const data=new SlashCommandBuilder().setName('embedbuilder').setDescription('Preview and post a custom embed.').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
.addStringOption(o=>o.setName('title').setDescription('Embed title').setRequired(true).setMaxLength(256)).addStringOption(o=>o.setName('description').setDescription('Embed description').setRequired(true).setMaxLength(3500)).addChannelOption(o=>o.setName('channel').setDescription('Destination channel').setRequired(true)).addStringOption(o=>o.setName('colour').setDescription('Hex colour such as #8B5CF6').setMaxLength(7)).addStringOption(o=>o.setName('image').setDescription('Optional HTTPS image URL').setMaxLength(500));
export async function execute(i){
 if(!i.guild)return i.reply({content:'Use this command inside a server.',ephemeral:true});
 const channel=i.options.getChannel('channel'),title=i.options.getString('title'),description=i.options.getString('description'),raw=i.options.getString('colour')||'#8B5CF6',image=i.options.getString('image');
 if(!channel?.isTextBased()||!channel.send)return i.reply({content:'Choose a text channel.',ephemeral:true});
 if(!/^#?[0-9a-fA-F]{6}$/.test(raw))return i.reply({content:'Colour must be a six-digit hex value.',ephemeral:true});
 if(image&&!/^https:\/\//i.test(image))return i.reply({content:'Image URL must start with https://.',ephemeral:true});
 const embed=new EmbedBuilder().setColor(parseInt(raw.replace('#',''),16)).setTitle(title).setDescription(description);if(image)embed.setImage(image);
 const key=i.id;drafts.set(key,{channelId:channel.id,embed:embed.toJSON(),userId:i.user.id,expiresAt:Date.now()+300000});
 const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('vanta:embedbuilder:send:'+key).setLabel('Post embed').setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId('vanta:embedbuilder:cancel:'+key).setLabel('Cancel').setStyle(ButtonStyle.Secondary));
 return i.reply({content:'Private preview — press Post to publish it.',embeds:[embed],components:[row],ephemeral:true});
}
export async function handleComponent(i){
 const [, , action,key]=i.customId.split(':'),draft=drafts.get(key);
 if(!draft||draft.expiresAt<Date.now()){drafts.delete(key);return i.update({content:'Preview expired. Run /embedbuilder again.',embeds:[],components:[]});}
 if(draft.userId!==i.user.id&&!i.memberPermissions?.has(PermissionFlagsBits.ManageMessages))return i.reply({content:'Only the creator or a message manager can post this.',ephemeral:true});
 drafts.delete(key);if(action==='cancel')return i.update({content:'Embed cancelled.',embeds:[],components:[]});
 const channel=await i.guild.channels.fetch(draft.channelId).catch(()=>null);if(!channel?.isTextBased()||!channel.send)return i.update({content:'Destination channel is unavailable.',embeds:[],components:[]});
 await channel.send({embeds:[draft.embed]});return i.update({content:'Embed posted in '+channel+'.',embeds:[],components:[]});
}
