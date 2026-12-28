import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
import { createServerSnapshot, summarizeSnapshot, validateSnapshotName, buildSnapshotRestorePreview } from '../lib/server-snapshots.js';

const MAX_SNAPSHOTS = 5;
export const data = new SlashCommandBuilder()
  .setName('snapshot')
  .setDescription('Save and inspect a snapshot of this server layout.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(s => s.setName('create').setDescription('Capture the current roles, channels and permissions.').addStringOption(o => o.setName('name').setDescription('A short name for this snapshot').setRequired(true).setMaxLength(32)))
  .addSubcommand(s => s.setName('list').setDescription('List saved server snapshots.'))
  .addSubcommand(s => s.setName('view').setDescription('Inspect a saved server snapshot.').addStringOption(o => o.setName('name').setDescription('Snapshot name').setRequired(true).setMaxLength(32)))
  .addSubcommand(s => s.setName('preview').setDescription('Preview what a snapshot restore would need to change. No changes are made.').addStringOption(o => o.setName('name').setDescription('Snapshot name').setRequired(true).setMaxLength(32)))
  .addSubcommand(s => s.setName('delete').setDescription('Delete a saved snapshot (does not change the server).').addStringOption(o => o.setName('name').setDescription('Snapshot name').setRequired(true).setMaxLength(32)));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Use this command inside a server.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  const settings = getGuildSettings(interaction.guildId);
  const snapshots = Array.isArray(settings.serverSnapshots) ? settings.serverSnapshots : [];

  if (sub === 'create') {
    const name = interaction.options.getString('name').trim();
    if (!validateSnapshotName(name)) return interaction.reply({ content: 'Use 2–32 letters, numbers, hyphens or underscores. Start with a letter or number.', ephemeral: true });
    if (snapshots.some(item => item.name.toLowerCase() === name.toLowerCase())) return interaction.reply({ content: 'A snapshot with that name already exists.', ephemeral: true });
    if (snapshots.length >= MAX_SNAPSHOTS) return interaction.reply({ content: 'You can keep up to ' + MAX_SNAPSHOTS + ' snapshots. Delete an old one before creating another.', ephemeral: true });
    await interaction.deferReply({ ephemeral: true });
    try {
      await interaction.guild.roles.fetch();
      await interaction.guild.channels.fetch();
      const snapshot = createServerSnapshot(interaction.guild, name, interaction.user.id);
      await updateGuildSettings(interaction.guildId, { serverSnapshots: [...snapshots, snapshot] });
      return interaction.editReply('✅ Saved **' + name + '**. Captured ' + snapshot.counts.roles + ' roles, ' + snapshot.counts.channels + ' channels and ' + snapshot.counts.categories + ' categories, including channel permission overwrites. This is a backup record only; it has not changed your server.');
    } catch (error) {
      return interaction.editReply('Could not create the snapshot: ' + error.message);
    }
  }

  if (sub === 'list') {
    if (!snapshots.length) return interaction.reply({ content: 'No snapshots saved yet. Use `/snapshot create` to capture this server.', ephemeral: true });
    const lines = snapshots.map(item => {
      const summary = summarizeSnapshot(item);
      return '**' + summary.name + '** — ' + summary.roles + ' roles, ' + summary.channels + ' channels • <t:' + Math.floor(summary.createdAt / 1000) + ':R>';
    });
    return interaction.reply({ content: '**VANTA server snapshots**\n' + lines.join('\n'), ephemeral: true });
  }

  const name = interaction.options.getString('name').trim();
  const index = snapshots.findIndex(item => item.name.toLowerCase() === name.toLowerCase());
  if (index < 0) return interaction.reply({ content: 'I could not find a snapshot named **' + name + '**.', ephemeral: true });

  if (sub === 'delete') {
    const next = snapshots.filter((_, i) => i !== index);
    await updateGuildSettings(interaction.guildId, { serverSnapshots: next });
    return interaction.reply({ content: '🗑️ Deleted snapshot **' + name + '**. Your Discord server was not changed.', ephemeral: true });
  }

  const snapshot = snapshots[index];
  const summary = summarizeSnapshot(snapshot);

  if (sub === 'preview') {
    await interaction.deferReply({ ephemeral: true });
    try {
      await interaction.guild.roles.fetch();
      await interaction.guild.channels.fetch();
      const preview = buildSnapshotRestorePreview(interaction.guild, snapshot);
      const list = (items, render) => items.length
        ? items.slice(0, 8).map(render).join('\n') + (items.length > 8 ? '\n…and ' + (items.length - 8) + ' more' : '')
        : 'None';
      const embed = new EmbedBuilder().setColor(0x9B6DFF)
        .setTitle('VANTA • Restore preview: ' + summary.name)
        .setDescription('Read-only comparison between the saved snapshot and the current server. No roles, channels or permissions have been changed.')
        .addFields(
          { name: 'Missing roles (' + preview.summary.missingRoles + ')', value: list(preview.missingRoles, item => '• ' + item.name + ' (' + item.id + ')') },
          { name: 'Changed roles (' + preview.summary.changedRoles + ')', value: list(preview.changedRoles, item => '• ' + item.name + ': ' + item.changes.join(', ')) },
          { name: 'Missing channels (' + preview.summary.missingChannels + ')', value: list(preview.missingChannels, item => '• #' + item.name + ' (' + item.id + ')') },
          { name: 'Changed channels (' + preview.summary.changedChannels + ')', value: list(preview.changedChannels, item => '• #' + item.name + ': ' + item.changes.join(', ')) },
          { name: 'Extra items preserved', value: preview.summary.preservedExtraRoles + ' additional role(s) and ' + preview.summary.preservedExtraChannels + ' additional channel(s). A restore will not delete them.' },
          { name: 'Safety', value: 'Destructive changes: 0. This release provides a preview only; it does not apply a restore.' },
        );
      return interaction.editReply({ embeds: [embed] });
    } catch (error) {
      return interaction.editReply('Could not build the restore preview: ' + error.message);
    }
  }

  const embed = new EmbedBuilder()
    .setColor(0x9B6DFF)
    .setTitle('VANTA • Snapshot: ' + summary.name)
    .setDescription('Saved layout for **' + summary.guildName + '**. This is a read-only inspection; no server changes have been made.')
    .addFields(
      { name: 'Roles', value: String(summary.roles), inline: true },
      { name: 'Channels', value: String(summary.channels), inline: true },
      { name: 'Categories', value: String(summary.categories), inline: true },
      { name: 'Created', value: '<t:' + Math.floor(summary.createdAt / 1000) + ':F>', inline: true },
      { name: 'Created by', value: '<@' + summary.createdBy + '>', inline: true },
      { name: 'Snapshot format', value: 'v' + snapshot.formatVersion, inline: true },
    )
    .setFooter({ text: 'Snapshots are records only. Restore functionality will use a separate review-and-confirm workflow.' });
  return interaction.reply({ embeds: [embed], ephemeral: true });
}
