import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
export const data = new SlashCommandBuilder().setName('avatar').setDescription('Show a user avatar.').addUserOption(o => o.setName('user').setDescription('User').setRequired(false));
export async function execute(interaction) {
  const user = interaction.options.getUser('user') ?? interaction.user;
  const url = user.displayAvatarURL({ size: 1024, extension: 'png' });
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle(`${user.username}'s avatar`).setImage(url).setURL(url);
  await interaction.reply({ embeds: [embed] });
}
