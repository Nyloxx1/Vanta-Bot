import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { addCase } from '../lib/store.js';
import { moderatorCanAct, isSelfOrBot } from '../lib/moderation.js';
export const data = new SlashCommandBuilder().setName('kick').setDescription('Kick a member.').setDefaultMemberPermissions(PermissionFlagsBits.KickMembers).addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)).addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(500).setRequired(false));
export async function execute(interaction) {
  const user = interaction.options.getUser('user'), reason = interaction.options.getString('reason') || 'No reason provided';
  const target = await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!target) return interaction.reply({ content: 'Member not found.', ephemeral: true });
  if (isSelfOrBot(interaction, user.id)) return interaction.reply({ content: 'You cannot kick yourself or VANTA.', ephemeral: true });
  if (!moderatorCanAct(interaction, target)) return interaction.reply({ content: 'You cannot moderate a member with an equal or higher role than yours.', ephemeral: true });
  if (!target.kickable) return interaction.reply({ content: 'I cannot kick that member. Check my role position and permissions.', ephemeral: true });
  await target.kick(reason);
  await addCase({ type: 'KICK', guildId: interaction.guildId, userId: user.id, moderatorId: interaction.user.id, reason, createdAt: new Date().toISOString() });
  await interaction.reply({ content: `Kicked **${user.tag}**. Reason: ${reason}` });
}
