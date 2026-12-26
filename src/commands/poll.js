import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } from 'discord.js';
export const data = new SlashCommandBuilder().setName('poll').setDescription('Create a reaction poll using a private form.').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages);
export async function execute(interaction) {
  const modal = new ModalBuilder().setCustomId('vanta:poll:submit').setTitle('Create a poll');
  const question = new TextInputBuilder().setCustomId('question').setLabel('Poll question').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(250);
  const first = new TextInputBuilder().setCustomId('option1').setLabel('Option 1 (required)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(80);
  const second = new TextInputBuilder().setCustomId('option2').setLabel('Option 2 (required)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(80);
  const third = new TextInputBuilder().setCustomId('option3').setLabel('Option 3 (optional)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(80);
  const fourth = new TextInputBuilder().setCustomId('option4').setLabel('Option 4 (optional)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(80);
  modal.addComponents(...[question, first, second, third, fourth].map(input => new ActionRowBuilder().addComponents(input)));
  await interaction.showModal(modal);
}
export async function handleModalSubmit(interaction) {
  const question = interaction.fields.getTextInputValue('question').trim();
  const options = [1, 2, 3, 4].map(n => interaction.fields.getTextInputValue('option' + n)?.trim()).filter(Boolean);
  if (!question || options.length < 2) return interaction.reply({ content: 'A poll needs a question and at least two options.', ephemeral: true });
  const emojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'];
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('📊 ' + question).setDescription(options.map((value, index) => emojis[index] + ' ' + value).join('\n')).setFooter({ text: 'Poll by ' + interaction.user.tag }).setTimestamp();
  const message = await interaction.channel.send({ embeds: [embed] });
  for (let index = 0; index < options.length; index++) await message.react(emojis[index]);
  await interaction.reply({ content: '📊 Poll created in ' + interaction.channel + '.', ephemeral: true });
}
