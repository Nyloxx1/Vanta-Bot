import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('threatmonitor')
  .setDescription('Configure alerts for sensitive server changes.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addBooleanOption(o => o.setName('enabled').setDescription('Enable or disable threat alerts'))
  .addBooleanOption(o => o.setName('role_changes').setDescription('Alert when roles are created, deleted or edited'))
  .addBooleanOption(o => o.setName('webhook_changes').setDescription('Alert when webhooks are created, edited or deleted'))
  .addBooleanOption(o => o.setName('bot_additions').setDescription('Alert when a bot is added'));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Threat monitor settings are only available inside a server.', ephemeral: true });
  const current = getGuildSettings(interaction.guildId).threatMonitor;
  const enabled = interaction.options.getBoolean('enabled');
  const roleChanges = interaction.options.getBoolean('role_changes');
  const webhookChanges = interaction.options.getBoolean('webhook_changes');
  const botAdditions = interaction.options.getBoolean('bot_additions');
  if ([enabled, roleChanges, webhookChanges, botAdditions].every(value => value === null)) {
    return interaction.reply({
      content: '**VANTA threat monitor**\nStatus: **' + (current.enabled ? 'enabled' : 'disabled') + '**\nRole changes: **' + (current.roleChanges ? 'on' : 'off') + '**\nWebhook changes: **' + (current.webhookChanges ? 'on' : 'off') + '**\nBot additions: **' + (current.botAdditions ? 'on' : 'off') + '**\nMode: **alert-only**. Alerts are sent to the configured server log channel. No automatic punishment or server changes are performed.',
      ephemeral: true
    });
  }
  const next = {
    ...current,
    enabled: enabled ?? current.enabled,
    roleChanges: roleChanges ?? current.roleChanges,
    webhookChanges: webhookChanges ?? current.webhookChanges,
    botAdditions: botAdditions ?? current.botAdditions,
    alertOnly: true
  };
  await updateGuildSettings(interaction.guildId, { threatMonitor: next });
  return interaction.reply({
    content: '✅ Threat monitor settings saved.\nStatus: **' + (next.enabled ? 'enabled' : 'disabled') + '**\nRole changes: **' + (next.roleChanges ? 'on' : 'off') + '**\nWebhook changes: **' + (next.webhookChanges ? 'on' : 'off') + '**\nBot additions: **' + (next.botAdditions ? 'on' : 'off') + '**\nMode remains **alert-only**.',
    ephemeral: true
  });
}
