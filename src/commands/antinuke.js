import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('antinuke')
  .setDescription('Configure destructive-action detection. VANTA only alerts; it never auto-punishes.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addBooleanOption(o => o.setName('enabled').setDescription('Enable or disable detection'))
  .addIntegerOption(o => o.setName('threshold').setDescription('Destructive actions by one actor (2–10)').setMinValue(2).setMaxValue(10))
  .addIntegerOption(o => o.setName('window').setDescription('Detection window in seconds (5–60)').setMinValue(5).setMaxValue(60));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Anti-nuke settings are only available inside a server.', ephemeral: true });
  const current = getGuildSettings(interaction.guildId).antiNuke;
  const enabled = interaction.options.getBoolean('enabled');
  const threshold = interaction.options.getInteger('threshold');
  const windowSeconds = interaction.options.getInteger('window');
  if (enabled === null && threshold === null && windowSeconds === null) {
    return interaction.reply({ content: 'Anti-nuke detection: **' + (current.enabled ? 'enabled' : 'disabled') + '**\nThreshold: **' + current.threshold + '** destructive actions in **' + current.windowSeconds + ' seconds**.\nMode: **alert-only** — VANTA never automatically bans, kicks, strips roles or locks the server.', ephemeral: true });
  }
  const next = { ...current, enabled: enabled ?? current.enabled, threshold: threshold ?? current.threshold, windowSeconds: windowSeconds ?? current.windowSeconds, alertOnly: true };
  await updateGuildSettings(interaction.guildId, { antiNuke: next });
  return interaction.reply({ content: 'Anti-nuke settings saved. Detection is **' + (next.enabled ? 'enabled' : 'disabled') + '**; threshold: **' + next.threshold + '** actions / **' + next.windowSeconds + ' seconds**. Alert-only mode cannot be disabled.', ephemeral: true });
}
