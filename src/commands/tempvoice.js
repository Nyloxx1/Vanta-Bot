import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
export const data=new SlashCommandBuilder().setName('tempvoice').setDescription('Configure temporary voice channels.').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
.addSubcommand(s=>s.setName('setup').setDescription('Choose the join-to-create voice channel.').addChannelOption(o=>o.setName('join_channel').setDescription('Members join here to create a room').addChannelTypes(ChannelType.GuildVoice).setRequired(true)).addChannelOption(o=>o.setName('category').setDescription('Category for generated rooms').addChannelTypes(ChannelType.GuildCategory)).addStringOption(o=>o.setName('prefix').setDescription('Room name prefix').setMaxLength(20)))
.addSubcommand(s=>s.setName('disable').setDescription('Disable temporary voice rooms.'));
export async function execute(i){
 if(!i.guild)return i.reply({content:'Use this command inside a server.',ephemeral:true});
 if(!i.memberPermissions.has(PermissionFlagsBits.ManageChannels))return i.reply({content:'You need Manage Channels.',ephemeral:true});
 if(!i.guild.members.me?.permissions.has(PermissionFlagsBits.ManageChannels)||!i.guild.members.me?.permissions.has(PermissionFlagsBits.MoveMembers))return i.reply({content:'VANTA needs Manage Channels and Move Members permissions to create and move members into temporary rooms.',ephemeral:true});
 if(i.options.getSubcommand()==='disable'){await updateGuildSettings(i.guildId,{tempVoiceJoinChannelId:null,tempVoiceCategoryId:null,tempVoicePrefix:null});return i.reply({content:'Temporary voice rooms disabled.',ephemeral:true});}
 const join=i.options.getChannel('join_channel'),category=i.options.getChannel('category');
 await updateGuildSettings(i.guildId,{tempVoiceJoinChannelId:join.id,tempVoiceCategoryId:category?.id||join.parentId||null,tempVoicePrefix:i.options.getString('prefix')||'➕・'});
 return i.reply({content:'Temporary voice rooms enabled. Joining '+join+' creates a room; empty generated rooms are deleted automatically.',ephemeral:true});
}
