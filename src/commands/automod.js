import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('automod').setDescription('Configure VANTA automatic moderation.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
 .addBooleanOption(o=>o.setName('enabled').setDescription('Enable or disable automod'))
 .addBooleanOption(o=>o.setName('block_invites').setDescription('Block Discord invite links'))
 .addIntegerOption(o=>o.setName('max_mentions').setDescription('Maximum user mentions per message (1–20)').setMinValue(1).setMaxValue(20))
 .addIntegerOption(o=>o.setName('max_messages').setDescription('Maximum messages per spam window (2–20)').setMinValue(2).setMaxValue(20))
 .addIntegerOption(o=>o.setName('window_seconds').setDescription('Spam detection window (3–30 seconds)').setMinValue(3).setMaxValue(30));
export async function execute(interaction) {
 const current=getGuildSettings(interaction.guildId);
 const enabled=interaction.options.getBoolean('enabled');
 const blockInvites=interaction.options.getBoolean('block_invites');
 const maxMentions=interaction.options.getInteger('max_mentions');
 const maxMessages=interaction.options.getInteger('max_messages');
 const windowSeconds=interaction.options.getInteger('window_seconds');
 if(enabled===null && blockInvites===null && maxMentions===null && maxMessages===null && windowSeconds===null) {
  const a=current.automod;
  return interaction.reply({content:`Automod: **${a.enabled?'ON':'OFF'}**\nInvite filter: **${a.blockInvites?'ON':'OFF'}**\nMention limit: **${a.maxMentions}**\nSpam limit: **${a.maxMessages} messages / ${a.windowSeconds}s**\nBlocked words: **${a.blockedWords.length}**`,ephemeral:true});
 }
 const automod={};
 if(enabled!==null) automod.enabled=enabled;
 if(blockInvites!==null) automod.blockInvites=blockInvites;
 if(maxMentions!==null) automod.maxMentions=maxMentions;
 if(maxMessages!==null) automod.maxMessages=maxMessages;
 if(windowSeconds!==null) automod.windowSeconds=windowSeconds;
 await updateGuildSettings(interaction.guildId,{automod});
 await interaction.reply({content:'Automod settings saved.',ephemeral:true});
}
