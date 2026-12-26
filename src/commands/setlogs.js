import { SlashCommandBuilder, PermissionFlagsBits, ChannelType, ActionRowBuilder, ChannelSelectMenuBuilder, EmbedBuilder } from 'discord.js';
import { updateGuildSettings, getGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('setlogs').setDescription('Open the VANTA log-channel selector.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
export async function execute(interaction) {
  const current = getGuildSettings(interaction.guildId).logChannelId;
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Log channel').setDescription('Choose where VANTA should send moderation, automod, message edit/delete, and member join/leave logs.\n\nCurrent channel: ' + (current ? '<#' + current + '>' : 'Not configured'));
  const row = new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('vanta:setlogs:channel').setPlaceholder('Select a text channel').setChannelTypes(ChannelType.GuildText));
  await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
}
export async function handleComponent(interaction) {
  const channelId = interaction.values?.[0];
  if (!channelId) return interaction.reply({ content: 'Select a channel first.', ephemeral: true });
  await updateGuildSettings(interaction.guildId, { logChannelId: channelId });
  await interaction.update({ content: '✅ VANTA server logs will now be sent to <#' + channelId + '>.', embeds: [], components: [] });
}
