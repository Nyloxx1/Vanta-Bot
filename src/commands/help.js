import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
export const data = new SlashCommandBuilder().setName('help').setDescription('Browse VANTA commands.');
export async function execute(interaction, client) {
  const commands = [...client.commands.values()].map((c) => `• /${c.data.name} — ${c.data.description}`).join('\n');
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Command centre').setDescription(commands || 'No commands loaded.').setFooter({ text: 'More features are being added.' });
  await interaction.reply({ embeds: [embed], ephemeral: true });
}
