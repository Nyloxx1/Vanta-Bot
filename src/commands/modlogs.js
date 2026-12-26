import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { getCases } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('modlogs').setDescription('View recent moderation cases.').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('user').setDescription('Optional member filter'));
export async function execute(interaction) {
  const user = interaction.options.getUser('user');
  const rows = getCases(interaction.guildId, user?.id).slice(-10).reverse();
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle(user ? `Mod logs • ${user.tag}` : 'Recent moderation cases').setDescription(rows.map((c, i) => `**${rows.length-i}. ${c.type}** <@${c.userId}> — ${c.reason || 'No reason'}\nModerator: <@${c.moderatorId}> • <t:${Math.floor(new Date(c.createdAt).getTime()/1000)}:R>`).join('\n\n') || 'No moderation cases found.').setFooter({ text: 'Showing up to 10 recent cases' });
  await interaction.reply({ embeds: [embed], ephemeral: true });
}
