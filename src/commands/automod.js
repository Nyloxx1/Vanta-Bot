import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('automod').setDescription('Configure VANTA automatic moderation.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
 .addBooleanOption(o=>o.setName('enabled').setDescription('Enable or disable automod'))
 .addBooleanOption(o=>o.setName('block_invites').setDescription('Block Discord invite links'))
 .addIntegerOption(o=>o.setName('max_mentions').setDescription('Maximum user mentions per message (1–20)').setMinValue(1).setMaxValue(20));
export async function execute(interaction) {
 const current=getGuildSettings(interaction.guildId);
 const enabled=interaction.options.getBoolean('enabled');
 const blockInvites=interaction.options.getBoolean('block_invites');
 const maxMentions=interaction.options.getInteger('max_mentions');
 if(enabled===null && blockInvites===null && maxMentions===null) {
  const a=current.automod;
  return interaction.reply({content:`Automod: **${a.enabled?'ON':'OFF'}**\nInvite filter: **${a.blockInvites?'ON':'OFF'}**\nMention limit: **${a.maxMentions}**\nBlocked words: **${a.blockedWords.length}**`,ephemeral:true});
 }
 const automod={};
 if(enabled!==null) automod.enabled=enabled;
 if(blockInvites!==null) automod.blockInvites=blockInvites;
 if(maxMentions!==null) automod.maxMentions=maxMentions;
 await updateGuildSettings(interaction.guildId,{automod});
 await interaction.reply({content:'Automod settings saved.',ephemeral:true});
}
