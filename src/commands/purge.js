import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
export const data = new SlashCommandBuilder().setName('purge').setDescription('Delete up to 100 recent messages.').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addIntegerOption(o => o.setName('amount').setDescription('Number of messages (1–100)').setMinValue(1).setMaxValue(100).setRequired(true));
export async function execute(interaction) {
  const amount = interaction.options.getInteger('amount');
  const deleted = await interaction.channel.bulkDelete(amount, true);
  await interaction.reply({ content: `Deleted ${deleted.size} recent message(s). Messages older than 14 days cannot be bulk-deleted.`, ephemeral: true });
}
