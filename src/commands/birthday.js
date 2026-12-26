import { SlashCommandBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, EmbedBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { setBirthday } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('birthday').setDescription('Save your birthday using a private form.');
export async function execute(interaction) {
  const modal = new ModalBuilder().setCustomId('vanta:birthday:save').setTitle('Save your birthday');
  const month = new TextInputBuilder().setCustomId('month').setLabel('Birth month (1–12)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(2).setPlaceholder('Example: 7');
  const day = new TextInputBuilder().setCustomId('day').setLabel('Birth day (1–31)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(2).setPlaceholder('Example: 24');
  modal.addComponents(new ActionRowBuilder().addComponents(month), new ActionRowBuilder().addComponents(day));
  await interaction.showModal(modal);
}
export async function handleModalSubmit(interaction) {
  const month = Number(interaction.fields.getTextInputValue('month'));
  const day = Number(interaction.fields.getTextInputValue('day'));
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > new Date(2024, month, 0).getDate()) {
    return interaction.reply({ content: 'That date is not valid. Enter a real month and day (February 29 is allowed).', ephemeral: true });
  }
  await setBirthday(interaction.guildId, interaction.user.id, String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0'));
  await interaction.reply({ content: '🎂 Your birthday has been saved! VANTA can now include you in this server’s birthday announcements.', ephemeral: true });
}
