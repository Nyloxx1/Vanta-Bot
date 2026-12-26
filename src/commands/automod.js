import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('automod')
  .setDescription('Open the interactive VANTA automod settings panel.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);

function panel(settings) {
  const a = settings.automod;
  const embed = new EmbedBuilder()
    .setColor(a.enabled ? 0x35B86B : 0xE0A030)
    .setTitle('VANTA • Automod settings')
    .setDescription('Manage automatic moderation using the buttons below. Changes save immediately.')
    .addFields(
      { name: 'Automod status', value: a.enabled ? '🟢 Enabled' : '🔴 Disabled', inline: true },
      { name: 'Invite links', value: a.blockInvites ? 'Blocked' : 'Allowed', inline: true },
      { name: 'Mention limit', value: String(a.maxMentions) + ' mentions per message', inline: true },
      { name: 'Spam threshold', value: a.maxMessages + ' messages in ' + a.windowSeconds + ' seconds', inline: true },
      { name: 'Blocked words', value: String(a.blockedWords.length), inline: true }
    )
    .setFooter({ text: 'Staff with Manage Messages or Administrator bypass automod.' })
    .setTimestamp();
  return embed;
}
function rows(settings) {
  const a = settings.automod;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('vanta:automod:toggle').setLabel(a.enabled ? 'Disable automod' : 'Enable automod').setStyle(a.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('vanta:automod:invites').setLabel(a.blockInvites ? 'Allow invites' : 'Block invites').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('vanta:automod:limits').setLabel('Edit limits').setStyle(ButtonStyle.Primary)
    )
  ];
}
async function showPanel(interaction, settings, update = false) {
  const payload = { content: 'Use the controls below to configure automatic moderation.', embeds: [panel(settings)], components: rows(settings), ephemeral: true };
  if (update) return interaction.update({ ...payload, ephemeral: undefined });
  return interaction.reply(payload);
}

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Use this panel inside a server.', ephemeral: true });
  await showPanel(interaction, getGuildSettings(interaction.guildId));
}

export async function handleComponent(interaction) {
  const settings = getGuildSettings(interaction.guildId);
  const action = interaction.customId.split(':')[2];
  if (action === 'limits') {
    const modal = new ModalBuilder().setCustomId('vanta:automod:limits:submit').setTitle('Automod spam limits');
    const mentions = new TextInputBuilder().setCustomId('mentions').setLabel('Maximum mentions (1–20)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(2).setValue(String(settings.automod.maxMentions));
    const messages = new TextInputBuilder().setCustomId('messages').setLabel('Maximum messages (2–20)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(2).setValue(String(settings.automod.maxMessages));
    const window = new TextInputBuilder().setCustomId('window').setLabel('Time window in seconds (3–30)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(2).setValue(String(settings.automod.windowSeconds));
    modal.addComponents(new ActionRowBuilder().addComponents(mentions), new ActionRowBuilder().addComponents(messages), new ActionRowBuilder().addComponents(window));
    return interaction.showModal(modal);
  }
  const patch = action === 'toggle' ? { enabled: !settings.automod.enabled } : action === 'invites' ? { blockInvites: !settings.automod.blockInvites } : null;
  if (!patch) return interaction.reply({ content: 'Unknown automod control. Run /automod again.', ephemeral: true });
  await updateGuildSettings(interaction.guildId, { automod: patch });
  await interaction.update({ content: 'Automod settings saved.', embeds: [panel(getGuildSettings(interaction.guildId))], components: rows(getGuildSettings(interaction.guildId)) });
}

export async function handleModalSubmit(interaction) {
  const mentions = Number(interaction.fields.getTextInputValue('mentions'));
  const messages = Number(interaction.fields.getTextInputValue('messages'));
  const windowSeconds = Number(interaction.fields.getTextInputValue('window'));
  if (!Number.isInteger(mentions) || mentions < 1 || mentions > 20 || !Number.isInteger(messages) || messages < 2 || messages > 20 || !Number.isInteger(windowSeconds) || windowSeconds < 3 || windowSeconds > 30) {
    return interaction.reply({ content: 'Invalid limits. Mentions must be 1–20, messages 2–20, and the time window 3–30 seconds.', ephemeral: true });
  }
  await updateGuildSettings(interaction.guildId, { automod: { maxMentions: mentions, maxMessages: messages, windowSeconds } });
  const updated = getGuildSettings(interaction.guildId);
  await interaction.reply({ content: '✅ Automod limits saved.\nMentions: ' + mentions + '\nSpam: ' + messages + ' messages / ' + windowSeconds + ' seconds.', ephemeral: true });
}
