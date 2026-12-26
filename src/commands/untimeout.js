import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { addCase } from '../lib/store.js';
import { moderatorCanAct, isSelfOrBot } from '../lib/moderation.js';
export const data = new SlashCommandBuilder().setName('untimeout').setDescription('Remove a member timeout.').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)).addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(500));
export async function execute(interaction) {
  const user = interaction.options.getUser('user');
  const reason = interaction.options.getString('reason') || 'No reason provided';
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!member) return interaction.reply({ content: 'Member not found.', ephemeral: true });
  if (isSelfOrBot(interaction, user.id)) return interaction.reply({ content: 'You cannot change your own timeout or VANTA’s timeout.', ephemeral: true });
  if (!moderatorCanAct(interaction, member)) return interaction.reply({ content: 'You cannot moderate a member with an equal or higher role than yours.', ephemeral: true });
  if (!member.moderatable) return interaction.reply({ content: 'I cannot edit that member. Check my role position and permissions.', ephemeral: true });
  if (!member.isCommunicationDisabled()) return interaction.reply({ content: 'That member is not timed out.', ephemeral: true });
  await member.timeout(null, reason);
  await addCase({ type: 'UNTIMEOUT', guildId: interaction.guildId, userId: user.id, moderatorId: interaction.user.id, reason, createdAt: new Date().toISOString() });
  await interaction.reply({ content: `Removed timeout for **${user.tag}**.` });
}
