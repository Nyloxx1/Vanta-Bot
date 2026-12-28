import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('antinuke')
  .setDescription('Configure destructive-action detection. VANTA only alerts; it never auto-punishes.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addBooleanOption(o => o.setName('enabled').setDescription('Enable or disable detection'))
  .addIntegerOption(o => o.setName('threshold').setDescription('Destructive actions by one actor (2–10)').setMinValue(2).setMaxValue(10))
  .addIntegerOption(o => o.setName('window').setDescription('Detection window in seconds (5–60)').setMinValue(5).setMaxValue(60))
  .addRoleOption(o => o.setName('bypass_role').setDescription('Role exempt from anti-nuke alerts'))
  .addBooleanOption(o => o.setName('remove_bypass').setDescription('Remove the selected bypass role instead of adding it'));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Anti-nuke settings are only available inside a server.', ephemeral: true });
  const current = getGuildSettings(interaction.guildId).antiNuke;
  const enabled = interaction.options.getBoolean('enabled');
  const threshold = interaction.options.getInteger('threshold');
  const windowSeconds = interaction.options.getInteger('window');
  const bypassRole = interaction.options.getRole('bypass_role');
  const removeBypass = interaction.options.getBoolean('remove_bypass') ?? false;
  if (enabled === null && threshold === null && windowSeconds === null && !bypassRole) {
    return interaction.reply({ content: 'Anti-nuke detection: **' + (current.enabled ? 'enabled' : 'disabled') + '**\nThreshold: **' + current.threshold + '** destructive actions in **' + current.windowSeconds + ' seconds**.\nBypass roles: **' + (current.bypassRoleIds.length ? current.bypassRoleIds.map(id => '<@&' + id + '>').join(', ') : 'none') + '**.\nMode: **alert-only** — VANTA never automatically bans, kicks, strips roles or locks the server.', ephemeral: true });
  }
  if (bypassRole && (bypassRole.id === interaction.guildId || bypassRole.managed)) {
    return interaction.reply({ content: 'Choose a normal, non-managed server role for the bypass.', ephemeral: true });
  }
  const bypassRoleIds = bypassRole
    ? (removeBypass ? current.bypassRoleIds.filter(id => id !== bypassRole.id) : [...new Set([...current.bypassRoleIds, bypassRole.id])])
    : current.bypassRoleIds;
  const next = { ...current, enabled: enabled ?? current.enabled, threshold: threshold ?? current.threshold, windowSeconds: windowSeconds ?? current.windowSeconds, bypassRoleIds, alertOnly: true };
  await updateGuildSettings(interaction.guildId, { antiNuke: next });
  return interaction.reply({ content: 'Anti-nuke settings saved. Detection is **' + (next.enabled ? 'enabled' : 'disabled') + '**; threshold: **' + next.threshold + '** actions / **' + next.windowSeconds + ' seconds**. Bypass roles: **' + (next.bypassRoleIds.length ? next.bypassRoleIds.map(id => '<@&' + id + '>').join(', ') : 'none') + '**. Alert-only mode cannot be disabled.', ephemeral: true });
}
