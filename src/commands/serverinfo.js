import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
export const data = new SlashCommandBuilder().setName('serverinfo').setDescription('Show information about this server.');
export async function execute(interaction) {
  const g = interaction.guild;
  const owner = await g.fetchOwner().catch(() => null);
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle(g.name).setThumbnail(g.iconURL({ size: 256 })).addFields(
    { name: 'Members', value: String(g.memberCount), inline: true },
    { name: 'Channels', value: String(g.channels.cache.size), inline: true },
    { name: 'Roles', value: String(g.roles.cache.size), inline: true },
    { name: 'Owner', value: owner ? owner.user.tag : 'Unavailable', inline: true },
    { name: 'Created', value: `<t:${Math.floor(g.createdTimestamp / 1000)}:D>`, inline: true },
    { name: 'Server ID', value: g.id, inline: true }
  );
  await interaction.reply({ embeds: [embed] });
}
