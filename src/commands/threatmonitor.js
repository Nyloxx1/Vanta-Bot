import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('threatmonitor')
  .setDescription('Configure alerts for sensitive server changes.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addBooleanOption(o => o.setName('enabled').setDescription('Enable or disable threat alerts'))
  .addBooleanOption(o => o.setName('role_changes').setDescription('Alert when roles are created, deleted or edited'))
  .addBooleanOption(o => o.setName('webhook_changes').setDescription('Alert when webhooks are created, edited or deleted'))
  .addBooleanOption(o => o.setName('bot_additions').setDescription('Alert when a bot is added'))
  .addRoleOption(o => o.setName('bypass_role').setDescription('Role exempt from threat alerts'))
  .addBooleanOption(o => o.setName('remove_bypass').setDescription('Remove the selected bypass role instead of adding it'));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Threat monitor settings are only available inside a server.', ephemeral: true });
  const current = getGuildSettings(interaction.guildId).threatMonitor;
  const enabled = interaction.options.getBoolean('enabled');
  const roleChanges = interaction.options.getBoolean('role_changes');
  const webhookChanges = interaction.options.getBoolean('webhook_changes');
  const botAdditions = interaction.options.getBoolean('bot_additions');
  const bypassRole = interaction.options.getRole('bypass_role');
  const removeBypass = interaction.options.getBoolean('remove_bypass') ?? false;
  if ([enabled, roleChanges, webhookChanges, botAdditions].every(value => value === null) && !bypassRole) {
    return interaction.reply({
      content: '**VANTA threat monitor**\nStatus: **' + (current.enabled ? 'enabled' : 'disabled') + '**\nRole changes: **' + (current.roleChanges ? 'on' : 'off') + '**\nWebhook changes: **' + (current.webhookChanges ? 'on' : 'off') + '**\nBot additions: **' + (current.botAdditions ? 'on' : 'off') + '**\nBypass roles: **' + (current.bypassRoleIds.length ? current.bypassRoleIds.map(id => '<@&' + id + '>').join(', ') : 'none') + '**\nMode: **alert-only**. No automatic punishment or server changes are performed.',
      ephemeral: true
    });
  }
  if (bypassRole && (bypassRole.id === interaction.guildId || bypassRole.managed)) {
    return interaction.reply({ content: 'Choose a normal, non-managed server role for the bypass.', ephemeral: true });
  }
  const bypassRoleIds = bypassRole
    ? (removeBypass ? current.bypassRoleIds.filter(id => id !== bypassRole.id) : [...new Set([...current.bypassRoleIds, bypassRole.id])])
    : current.bypassRoleIds;
  const next = {
    ...current,
    enabled: enabled ?? current.enabled,
    roleChanges: roleChanges ?? current.roleChanges,
    webhookChanges: webhookChanges ?? current.webhookChanges,
    botAdditions: botAdditions ?? current.botAdditions,
    bypassRoleIds,
    alertOnly: true
  };
  await updateGuildSettings(interaction.guildId, { threatMonitor: next });
  return interaction.reply({
    content: 'Threat monitor settings saved.\nStatus: **' + (next.enabled ? 'enabled' : 'disabled') + '**\nRole changes: **' + (next.roleChanges ? 'on' : 'off') + '**\nWebhook changes: **' + (next.webhookChanges ? 'on' : 'off') + '**\nBot additions: **' + (next.botAdditions ? 'on' : 'off') + '**\nBypass roles: **' + (next.bypassRoleIds.length ? next.bypassRoleIds.map(id => '<@&' + id + '>').join(', ') : 'none') + '**\nMode remains **alert-only**.',
    ephemeral: true
  });
}
