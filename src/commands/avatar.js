import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, UserSelectMenuBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

export const data = new SlashCommandBuilder()
  .setName('avatar')
  .setDescription('View a member avatar in full size.');

export async function execute(interaction) {
  const row = new ActionRowBuilder().addComponents(
    new UserSelectMenuBuilder().setCustomId('vanta:avatar:select').setPlaceholder('Choose whose avatar to view').setMinValues(1).setMaxValues(1)
  );
  const self = new ButtonBuilder().setCustomId('vanta:avatar:self').setLabel('My avatar').setStyle(ButtonStyle.Secondary);
  await interaction.reply({ content: 'Choose a member to view their profile picture.', components: [row, new ActionRowBuilder().addComponents(self)], ephemeral: true });
}

export async function handleComponent(interaction) {
  const userId = interaction.isUserSelectMenu() ? interaction.values[0] : interaction.user.id;
  const user = await interaction.client.users.fetch(userId).catch(() => null);
  if (!user) return interaction.reply({ content: 'I could not load that user. Please try again.', ephemeral: true });
  const url = user.displayAvatarURL({ size: 4096, extension: 'png' });
  const embed = new EmbedBuilder()
    .setColor(0x9B6DFF)
    .setTitle(user.tag + ' • Avatar')
    .setDescription('[Open full-size avatar](' + url + ')')
    .setImage(url)
    .setFooter({ text: 'Original Discord avatar • 4096px' })
    .setTimestamp();
  await interaction.update({ content: null, embeds: [embed], components: [] });
}
