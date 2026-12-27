import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
import { createDefaultPermissionConfig, PERMISSION_TARGETS, updatePermissionRule } from '../lib/command-permissions.js';

const actionChoices = [{ name: 'Allow', value: 'allow' }, { name: 'Deny', value: 'deny' }];
const publicChannelChoices = [{ name: 'Add to allowed public-response channels', value: 'add' }, { name: 'Remove from allowed public-response channels', value: 'remove' }];

export const data = new SlashCommandBuilder()
  .setName('permissions')
  .setDescription('Manage VANTA command and channel permissions.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(s => s.setName('setup').setDescription('Enable recommended VANTA permission defaults.'))
  .addSubcommand(s => s.setName('view').setDescription('View the current VANTA permission rules.'))
  .addSubcommand(s => s.setName('preferred').setDescription('Set the suggested channel for VANTA commands.')
    .addChannelOption(o => o.setName('channel').setDescription('Preferred command channel').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)))
  .addSubcommand(s => s.setName('clearpreferred').setDescription('Remove the preferred VANTA command channel.'))
  .addSubcommand(s => s.setName('publicchannel').setDescription('Choose where VANTA may send public command responses.')
    .addStringOption(o => o.setName('action').setDescription('Add or remove a channel').setRequired(true).addChoices(...publicChannelChoices))
    .addChannelOption(o => o.setName('channel').setDescription('Channel to configure').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)))
  .addSubcommand(s => s.setName('clearpublicchannels').setDescription('Allow public command responses in every channel again.'))
  .addSubcommand(s => s.setName('role').setDescription('Allow or deny a role for a command or group.')
    .addStringOption(o => o.setName('action').setDescription('Allow or deny').setRequired(true).addChoices(...actionChoices))
    .addStringOption(o => o.setName('target').setDescription('Command or command group').setRequired(true).setAutocomplete(true))
    .addRoleOption(o => o.setName('role').setDescription('Role to configure').setRequired(true)))
  .addSubcommand(s => s.setName('channel').setDescription('Allow or block a command or group in a channel.')
    .addStringOption(o => o.setName('action').setDescription('Allow or deny').setRequired(true).addChoices(...actionChoices))
    .addStringOption(o => o.setName('target').setDescription('Command or command group; use all for every command').setRequired(true).setAutocomplete(true))
    .addChannelOption(o => o.setName('channel').setDescription('Channel to configure').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum).setRequired(true)))
  .addSubcommand(s => s.setName('reset').setDescription('Reset VANTA permission rules to recommended defaults.'));

function requireAdmin(i) {
  return i.memberPermissions?.has(PermissionFlagsBits.ManageGuild) || i.memberPermissions?.has(PermissionFlagsBits.Administrator) || i.guild?.ownerId === i.user.id;
}

function describeRules(rules, label) {
  const lines = [];
  for (const [target, rule] of Object.entries(rules || {})) {
    for (const id of rule.allow || []) lines.push('• ' + target + ' — allow ' + label(id));
    for (const id of rule.deny || []) lines.push('• ' + target + ' — deny ' + label(id));
  }
  return lines;
}

export async function execute(i) {
  if (!i.guild) return i.reply({ content: 'Use this command inside a server.', ephemeral: true });
  if (!requireAdmin(i)) return i.reply({ content: 'You need Manage Server to change VANTA permissions.', ephemeral: true });
  const settings = getGuildSettings(i.guildId);
  const current = settings.commandPermissions || createDefaultPermissionConfig();
  const sub = i.options.getSubcommand();

  if (sub === 'setup') {
    await updateGuildSettings(i.guildId, { commandPermissions: createDefaultPermissionConfig() });
    return i.reply({ content: '✅ VANTA permission management is enabled. Public commands are available to members; sensitive commands remain staff-only by default. Use `/permissions channel` to restrict commands in channels such as #general.', ephemeral: true });
  }
  if (sub === 'preferred') {
    const channel = i.options.getChannel('channel');
    const next = { ...current, preferredChannelId: channel.id };
    await updateGuildSettings(i.guildId, { commandPermissions: next });
    return i.reply({ content: '✅ ' + channel.toString() + ' is now the preferred VANTA command channel. Commands will still work in other channels unless you add a Deny rule.', ephemeral: true });
  }
  if (sub === 'clearpreferred') {
    const next = { ...current, preferredChannelId: null };
    await updateGuildSettings(i.guildId, { commandPermissions: next });
    return i.reply({ content: '✅ Preferred command channel cleared. Channel access rules were not changed.', ephemeral: true });
  }
  if (sub === 'publicchannel') {
    const action = i.options.getString('action');
    const channel = i.options.getChannel('channel');
    const existing = Array.isArray(current.publicResponseChannelIds) ? [...current.publicResponseChannelIds] : [];
    const nextIds = action === 'add'
      ? [...new Set([...existing, channel.id])]
      : existing.filter(id => id !== channel.id);
    await updateGuildSettings(i.guildId, { commandPermissions: { ...current, publicResponseChannelIds: nextIds } });
    return i.reply({
      content: action === 'add'
        ? '✅ Public VANTA command responses are now allowed in ' + channel.toString() + '. Responses in other channels will be private.'
        : '✅ Removed ' + channel.toString() + ' from the allowed public-response channels. Ephemeral responses remain available everywhere.',
      ephemeral: true,
    });
  }
  if (sub === 'clearpublicchannels') {
    await updateGuildSettings(i.guildId, { commandPermissions: { ...current, publicResponseChannelIds: null } });
    return i.reply({ content: '✅ Public VANTA command responses are allowed in every channel again.', ephemeral: true });
  }
  if (sub === 'reset') {
    await updateGuildSettings(i.guildId, { commandPermissions: createDefaultPermissionConfig() });
    return i.reply({ content: '↩️ VANTA permission rules have been reset to the recommended defaults. Existing Discord channel permissions were not changed.', ephemeral: true });
  }
  if (sub === 'role' || sub === 'channel') {
    const action = i.options.getString('action');
    const target = i.options.getString('target');
    const entity = sub === 'role' ? i.options.getRole('role') : i.options.getChannel('channel');
    const next = updatePermissionRule(current, sub === 'role' ? 'roles' : 'channels', target, action, entity.id);
    await updateGuildSettings(i.guildId, { commandPermissions: next });
    return i.reply({ content: '✅ ' + (sub === 'role' ? 'Role ' + entity.name : 'Channel ' + entity.name) + ' is now set to **' + action + '** for `' + target + '`. Use `/permissions view` to review the rules.', ephemeral: true });
  }

  const roleLabel = id => i.guild.roles.cache.get(id)?.name || 'deleted role (' + id + ')';
  const channelLabel = id => i.guild.channels.cache.get(id)?.name ? '#' + i.guild.channels.cache.get(id).name : 'deleted channel (' + id + ')';
  const roleLines = describeRules(current.roles, roleLabel);
  const channelLines = describeRules(current.channels, channelLabel);
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Permission manager')
    .setDescription('Status: **' + (current.enabled ? 'Enabled' : 'Not enabled — run /permissions setup') + '**\nPreferred command channel: **' + (current.preferredChannelId ? (i.guild.channels.cache.get(current.preferredChannelId)?.toString() || 'Deleted channel') : 'Not set') + '**\nAllowed public-response channels: **' + (Array.isArray(current.publicResponseChannelIds) ? (current.publicResponseChannelIds.map(id => i.guild.channels.cache.get(id)?.toString() || 'Deleted channel').join(', ') || 'None') : 'All channels') + '**\n\nPublic responses outside the allowed list are made private; ephemeral responses work everywhere. Role rules grant or deny command access. Channel Deny rules block command use; Allow rules create exceptions. Server administrators always retain access.')
    .addFields(
      { name: 'Role rules', value: roleLines.slice(0, 10).join('\n') || 'No custom role rules.', inline: false },
      { name: 'Channel rules', value: channelLines.slice(0, 10).join('\n') || 'No custom channel rules.', inline: false },
    );
  return i.reply({ embeds: [embed], ephemeral: true });
}

export async function autocomplete(i) {
  const focused = i.options.getFocused().toLowerCase();
  const matches = PERMISSION_TARGETS
    .filter(target => target.includes(focused))
    .slice(0, 25)
    .map(target => ({ name: target, value: target }));
  return i.respond(matches);
}
