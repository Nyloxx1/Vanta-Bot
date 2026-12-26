import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

export const data = new SlashCommandBuilder()
  .setName('botinfo')
  .setDescription('Show detailed information about VANTA.');

export async function execute(interaction, client) {
  const uptimeSeconds = Math.floor(client.uptime / 1000);
  const days = Math.floor(uptimeSeconds / 86400);
  const hours = Math.floor((uptimeSeconds % 86400) / 3600);
  const minutes = Math.floor((uptimeSeconds % 3600) / 60);
  const memory = process.memoryUsage();
  const formatBytes = (bytes) => (bytes / 1024 / 1024).toFixed(1) + ' MB';
  const wsPing = Number.isFinite(client.ws.ping) ? Math.round(client.ws.ping) + ' ms' : 'Unavailable';
  const embed = new EmbedBuilder()
    .setColor(0x9B6DFF)
    .setAuthor({ name: 'VANTA • Bot information', iconURL: client.user.displayAvatarURL() })
    .setTitle('Your server. Your community. One bot.')
    .setThumbnail(client.user.displayAvatarURL({ size: 512 }))
    .setDescription('VANTA is a modular community bot with moderation, server configuration, engagement, economy and utility tools.')
    .addFields(
      { name: '🌐 Connected servers', value: String(client.guilds.cache.size), inline: true },
      { name: '⚙️ Loaded commands', value: String(client.commands.size), inline: true },
      { name: '📡 Gateway ping', value: wsPing, inline: true },
      { name: '⏱️ Uptime', value: [days && days + 'd', hours + 'h', minutes + 'm'].filter(Boolean).join(' '), inline: true },
      { name: '🏷️ Version', value: '0.2.0', inline: true },
      { name: '🧩 Library', value: 'discord.js v14', inline: true },
      { name: '🧠 Heap used', value: formatBytes(memory.heapUsed), inline: true },
      { name: '💾 Process memory', value: formatBytes(memory.rss), inline: true },
      { name: '🖥️ Runtime', value: 'Node.js ' + process.versions.node, inline: true }
    )
    .setFooter({ text: 'VANTA • Community platform' })
    .setTimestamp();
  await interaction.reply({ embeds: [embed], ephemeral: true });
}
