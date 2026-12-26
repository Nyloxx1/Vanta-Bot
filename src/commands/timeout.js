import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { addCase } from '../lib/store.js';
import { moderatorCanAct, isSelfOrBot } from '../lib/moderation.js';
export const data = new SlashCommandBuilder().setName('timeout').setDescription('Temporarily timeout a member.').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)).addIntegerOption(o => o.setName('minutes').setDescription('Duration, 1–40320 minutes').setMinValue(1).setMaxValue(40320).setRequired(true)).addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(500).setRequired(false));
export async function execute(interaction) {
  const user = interaction.options.getUser('user'), minutes = interaction.options.getInteger('minutes'), reason = interaction.options.getString('reason') || 'No reason provided';
  const target = await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!target) return interaction.reply({ content: 'Member not found.', ephemeral: true });
  if (isSelfOrBot(interaction, user.id)) return interaction.reply({ content: 'You cannot timeout yourself or VANTA.', ephemeral: true });
  if (!moderatorCanAct(interaction, target)) return interaction.reply({ content: 'You cannot moderate a member with an equal or higher role than yours.', ephemeral: true });
  if (!target.moderatable) return interaction.reply({ content: 'I cannot timeout that member. Check my role position and permissions.', ephemeral: true });
  await target.timeout(minutes * 60_000, reason);
  await addCase({ type: 'TIMEOUT', guildId: interaction.guildId, userId: user.id, moderatorId: interaction.user.id, reason, createdAt: new Date().toISOString(), durationMinutes: minutes });
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('Member timed out').setDescription(`${user} was timed out for **${minutes} minute(s)**.\n**Reason:** ${reason}`);
  await interaction.reply({ embeds: [embed] });
}
