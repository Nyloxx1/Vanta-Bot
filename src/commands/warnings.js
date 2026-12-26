import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { getWarnings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('warnings').setDescription('View a member warning history.').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('user').setDescription('Member').setRequired(true));
export async function execute(interaction) {
  const user = interaction.options.getUser('user');
  const rows = getWarnings(interaction.guildId, user.id);
  const body = rows.slice(-10).map((w, i) => `**${Math.max(1, rows.length - Math.min(rows.length, 10) + i + 1)}.** ${w.reason} — <@!${w.moderatorId}> (<t:${Math.floor(new Date(w.createdAt).getTime()/1000)}:R>)`).join('\n');
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle(`Warnings • ${user.tag}`).setDescription(body || 'No warnings recorded.').setFooter({ text: `${rows.length} total warning(s)` });
  await interaction.reply({ embeds: [embed], ephemeral: true });
}
