import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { addCase } from '../lib/store.js';
import { moderatorCanAct, isSelfOrBot } from '../lib/moderation.js';
export const data = new SlashCommandBuilder().setName('ban').setDescription('Ban a user from this server.').setDefaultMemberPermissions(PermissionFlagsBits.BanMembers).addUserOption(o => o.setName('user').setDescription('User to ban').setRequired(true)).addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(500).setRequired(false)).addIntegerOption(o => o.setName('delete_days').setDescription('Delete message history (0–7 days)').setMinValue(0).setMaxValue(7).setRequired(false));
export async function execute(interaction) {
  const user = interaction.options.getUser('user'), reason = interaction.options.getString('reason') || 'No reason provided', days = interaction.options.getInteger('delete_days') ?? 0;
  if (isSelfOrBot(interaction, user.id)) return interaction.reply({ content: 'You cannot ban yourself or VANTA.', ephemeral: true });
  const target = await interaction.guild.members.fetch(user.id).catch(() => null);
  if (target && !moderatorCanAct(interaction, target)) return interaction.reply({ content: 'You cannot moderate a member with an equal or higher role than yours.', ephemeral: true });
  if (target && !target.bannable) return interaction.reply({ content: 'I cannot ban that member. Check my role position and permissions.', ephemeral: true });
  await interaction.guild.members.ban(user.id, { reason, deleteMessageSeconds: days * 86400 });
  await addCase({ type: 'BAN', guildId: interaction.guildId, userId: user.id, moderatorId: interaction.user.id, reason, createdAt: new Date().toISOString() });
  await interaction.reply({ content: `Banned **${user.tag}**. Reason: ${reason}` });
}
