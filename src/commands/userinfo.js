import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
export const data = new SlashCommandBuilder().setName('userinfo').setDescription('Show information about a server member.').addUserOption(o => o.setName('user').setDescription('Member to inspect').setRequired(false));
export async function execute(interaction) {
  const user = interaction.options.getUser('user') ?? interaction.user;
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle(user.tag).setThumbnail(user.displayAvatarURL({ size: 256 })).addFields(
    { name: 'User ID', value: user.id, inline: true },
    { name: 'Account created', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true },
    { name: 'Joined server', value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Unknown', inline: true },
    { name: 'Roles', value: member ? (member.roles.cache.filter(r => r.id !== interaction.guild.id).map(r => r.toString()).join(', ').slice(0, 1000) || 'None') : 'Not a member' }
  );
  await interaction.reply({ embeds: [embed] });
}
