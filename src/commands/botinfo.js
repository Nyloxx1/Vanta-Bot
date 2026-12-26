import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

export const data = new SlashCommandBuilder()
  .setName('botinfo')
  .setDescription('Show information about VANTA.');

export async function execute(interaction, client) {
  const seconds = Math.floor(client.uptime / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const embed = new EmbedBuilder()
    .setColor(0x9B6DFF)
    .setTitle('VANTA')
    .setDescription('Your server. Your community. One bot.')
    .setThumbnail(client.user.displayAvatarURL())
    .addFields(
      { name: 'Servers', value: String(client.guilds.cache.size), inline: true },
      { name: 'Commands', value: String(client.commands.size), inline: true },
      { name: 'Uptime', value: `${hours}h ${minutes}m`, inline: true },
      { name: 'Version', value: '0.2.0', inline: true },
    )
    .setFooter({ text: 'VANTA • Community platform' })
    .setTimestamp();
  await interaction.reply({ embeds: [embed] });
}
