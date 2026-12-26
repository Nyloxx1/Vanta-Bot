import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { clearWarnings, addCase } from '../lib/store.js';
import { moderatorCanAct } from '../lib/moderation.js';
export const data = new SlashCommandBuilder().setName('clearwarnings').setDescription('Clear a member warning history.').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('user').setDescription('Member').setRequired(true));
export async function execute(interaction) {
  const user = interaction.options.getUser('user');
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  if (member && !moderatorCanAct(interaction, member)) return interaction.reply({ content: 'You cannot clear warnings for a member with an equal or higher role than yours.', ephemeral: true });
  const count = await clearWarnings(interaction.guildId, user.id);
  await addCase({ type: 'CLEAR_WARNINGS', guildId: interaction.guildId, userId: user.id, moderatorId: interaction.user.id, reason: `Cleared ${count} warning(s)`, createdAt: new Date().toISOString() });
  await interaction.reply({ content: `Cleared ${count} warning(s) for **${user.tag}**.`, ephemeral: true });
}
