import { SlashCommandBuilder, PermissionFlagsBits, ChannelType, ActionRowBuilder, ChannelSelectMenuBuilder, EmbedBuilder } from 'discord.js';
import { updateGuildSettings, getGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('setbirthdays').setDescription('Choose the birthday announcement channel.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
export async function execute(interaction) {
  const current = getGuildSettings(interaction.guildId).birthdayChannelId;
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Birthday announcements').setDescription('Choose the text channel where VANTA should celebrate member birthdays.\n\nCurrent channel: ' + (current ? '<#' + current + '>' : 'Not configured') + '\nMembers can save their birthday with /birthday.');
  const row = new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('vanta:setbirthdays:channel').setPlaceholder('Select a text channel').setChannelTypes(ChannelType.GuildText));
  await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
}
export async function handleComponent(interaction) {
  const channelId = interaction.values?.[0];
  if (!channelId) return interaction.reply({ content: 'Select a channel first.', ephemeral: true });
  await updateGuildSettings(interaction.guildId, { birthdayChannelId: channelId });
  await interaction.update({ content: '🎂 Birthday announcements will now be posted in <#' + channelId + '>.', embeds: [], components: [] });
}
