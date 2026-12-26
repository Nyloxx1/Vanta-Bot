import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } from 'discord.js';
export const data = new SlashCommandBuilder().setName('announce').setDescription('Compose and post an announcement using a private form.').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages);
export async function execute(interaction) {
  const modal = new ModalBuilder().setCustomId('vanta:announce:submit').setTitle('Create announcement');
  const message = new TextInputBuilder().setCustomId('message').setLabel('Announcement text').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(3500).setPlaceholder('Write your announcement...');
  modal.addComponents(new ActionRowBuilder().addComponents(message));
  await interaction.showModal(modal);
}
export async function handleModalSubmit(interaction) {
  const message = interaction.fields.getTextInputValue('message').trim();
  if (!message) return interaction.reply({ content: 'Announcement text cannot be empty.', ephemeral: true });
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('📢 Announcement').setDescription(message).setFooter({ text: 'Posted by ' + interaction.user.tag }).setTimestamp();
  await interaction.channel.send({ embeds: [embed] });
  await interaction.reply({ content: '📢 Announcement posted in ' + interaction.channel + '.', ephemeral: true });
}
