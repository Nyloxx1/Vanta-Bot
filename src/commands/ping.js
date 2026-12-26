import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

export const data = new SlashCommandBuilder()
  .setName('ping')
  .setDescription('Check VANTA response time and Discord API latency.');

export async function execute(interaction, client) {
  const sent = await interaction.reply({ content: 'Checking connection…', fetchReply: true });
  const latency = sent.createdTimestamp - interaction.createdTimestamp;
  const apiLatency = Math.round(client.ws.ping);
  const embed = new EmbedBuilder()
    .setColor(0x9B6DFF)
    .setTitle('VANTA • Connection')
    .addFields(
      { name: 'Response', value: `${latency} ms`, inline: true },
      { name: 'Discord API', value: `${apiLatency} ms`, inline: true },
    )
    .setTimestamp();
  await interaction.editReply({ content: null, embeds: [embed] });
}
