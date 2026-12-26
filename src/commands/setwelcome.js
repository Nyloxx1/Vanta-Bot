import { SlashCommandBuilder, PermissionFlagsBits, ChannelType, ActionRowBuilder, ChannelSelectMenuBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('setwelcome').setDescription('Configure welcome messages using an interactive panel.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
export async function execute(interaction) {
  const settings = getGuildSettings(interaction.guildId);
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Welcome messages').setDescription('Choose a channel and customise the message new members receive.\n\nCurrent channel: ' + (settings.welcomeChannelId ? '<#' + settings.welcomeChannelId + '>' : 'Not configured') + '\nCurrent message: ' + (settings.welcomeMessage || 'Welcome {user} to {server}!') + '\n\nPlaceholders: `{user}`, `{server}`, and `{count}`.');
  const channel = new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('vanta:setwelcome:channel').setPlaceholder('Choose a welcome text channel').setChannelTypes(ChannelType.GuildText));
  const message = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('vanta:setwelcome:message').setLabel('Edit welcome message').setStyle(ButtonStyle.Primary));
  await interaction.reply({ embeds: [embed], components: [channel, message], ephemeral: true });
}
export async function handleComponent(interaction) {
  const action = interaction.customId.split(':')[2];
  if (action === 'channel') {
    const channelId = interaction.values[0];
    await updateGuildSettings(interaction.guildId, { welcomeChannelId: channelId });
    const settings = getGuildSettings(interaction.guildId);
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Welcome messages').setDescription('Choose a channel and customise the message new members receive.\n\nCurrent channel: <#' + channelId + '>\nCurrent message: ' + (settings.welcomeMessage || 'Welcome {user} to {server}!') + '\n\nPlaceholders: `{user}`, `{server}`, and `{count}`.');
    const channelRow = new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('vanta:setwelcome:channel').setPlaceholder('Choose a welcome text channel').setChannelTypes(ChannelType.GuildText));
    const messageRow = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('vanta:setwelcome:message').setLabel('Edit welcome message').setStyle(ButtonStyle.Primary));
    return interaction.update({ content: '✅ Welcome channel saved.', embeds: [embed], components: [channelRow, messageRow] });
  }
  if (action === 'message') {
    const modal = new ModalBuilder().setCustomId('vanta:setwelcome:message:submit').setTitle('Edit welcome message');
    const input = new TextInputBuilder().setCustomId('message').setLabel('Welcome message (use {user}, {server}, {count})').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000).setValue(getGuildSettings(interaction.guildId).welcomeMessage || 'Welcome {user} to {server}!');
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
  }
}
export async function handleModalSubmit(interaction) {
  const message = interaction.fields.getTextInputValue('message').trim();
  if (!message) return interaction.reply({ content: 'The welcome message cannot be empty.', ephemeral: true });
  await updateGuildSettings(interaction.guildId, { welcomeMessage: message });
  await interaction.reply({ content: '✅ Welcome message saved.', ephemeral: true });
}
