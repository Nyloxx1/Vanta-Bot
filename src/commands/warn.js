import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { addWarning } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('warn').setDescription('Issue a member warning.').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('user').setDescription('Member to warn').setRequired(true)).addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(500).setRequired(true));
export async function execute(interaction) {
  const user = interaction.options.getUser('user');
  const reason = interaction.options.getString('reason');
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!member) return interaction.reply({ content: 'That user is not in this server.', ephemeral: true });
  if (user.id === interaction.user.id || user.id === interaction.client.user.id) return interaction.reply({ content: 'You cannot warn yourself or VANTA.', ephemeral: true });
  const count = await addWarning({ guildId: interaction.guildId, userId: user.id, moderatorId: interaction.user.id, reason, createdAt: new Date().toISOString() });
  const embed = new EmbedBuilder().setColor(0xF0B44D).setTitle('Warning issued').setDescription(`${user} has been warned. Warning #${count}\n**Reason:** ${reason}`).setFooter({ text: `Moderator: ${interaction.user.tag}` });
  await interaction.reply({ embeds: [embed] });
}
