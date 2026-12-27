import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('massmention')
  .setDescription('Configure protection against mass mentions.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addBooleanOption(o => o.setName('enabled').setDescription('Enable or disable mass-mention protection'))
  .addIntegerOption(o => o.setName('max_mentions').setDescription('Maximum combined user, role and everyone mentions (1–30)').setMinValue(1).setMaxValue(30))
  .addBooleanOption(o => o.setName('block_everyone').setDescription('Delete messages containing @everyone'))
  .addBooleanOption(o => o.setName('block_here').setDescription('Delete messages containing @here'));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Mass-mention settings are only available inside a server.', ephemeral: true });
  const current = getGuildSettings(interaction.guildId).massMentionProtection;
  const enabled = interaction.options.getBoolean('enabled');
  const maxMentions = interaction.options.getInteger('max_mentions');
  const blockEveryone = interaction.options.getBoolean('block_everyone');
  const blockHere = interaction.options.getBoolean('block_here');
  if (enabled === null && maxMentions === null && blockEveryone === null && blockHere === null) {
    return interaction.reply({ content: 'Mass-mention protection: **' + (current.enabled ? 'enabled' : 'disabled') + '**\nMention limit: **' + current.maxMentions + '**\nBlock @everyone: **' + current.blockEveryone + '**\nBlock @here: **' + current.blockHere + '**.\nStaff with Manage Messages or Administrator bypass this filter.', ephemeral: true });
  }
  const next = { ...current, enabled: enabled ?? current.enabled, maxMentions: maxMentions ?? current.maxMentions, blockEveryone: blockEveryone ?? current.blockEveryone, blockHere: blockHere ?? current.blockHere };
  await updateGuildSettings(interaction.guildId, { massMentionProtection: next });
  return interaction.reply({ content: 'Mass-mention settings saved. Protection is **' + (next.enabled ? 'enabled' : 'disabled') + '** with a limit of **' + next.maxMentions + '**.', ephemeral: true });
}
