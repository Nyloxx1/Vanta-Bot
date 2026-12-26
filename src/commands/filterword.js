import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('filterword').setDescription('Manage VANTA blocked words using buttons and text boxes.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
function makePanel(settings) {
  const words = settings.automod.blockedWords;
  return new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Word filter').setDescription('Add or remove a blocked word or phrase. Matching is case-insensitive.\n\n**' + words.length + ' filters configured**\n' + (words.slice(0, 15).map(word => '• `' + word + '`').join('\n') || 'No blocked words yet.') + (words.length > 15 ? '\n…and ' + (words.length - 15) + ' more.' : ''));
}
function buttons() {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('vanta:filterword:add').setLabel('Add word or phrase').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('vanta:filterword:remove').setLabel('Remove word or phrase').setStyle(ButtonStyle.Danger)
  )];
}
export async function execute(interaction) {
  await interaction.reply({ content: 'Manage the server word filter below. Changes save immediately.', embeds: [makePanel(getGuildSettings(interaction.guildId))], components: buttons(), ephemeral: true });
}
export async function handleComponent(interaction) {
  const action = interaction.customId.split(':')[2];
  const modal = new ModalBuilder().setCustomId('vanta:filterword:' + action + ':submit').setTitle(action === 'add' ? 'Add blocked phrase' : 'Remove blocked phrase');
  const input = new TextInputBuilder().setCustomId('word').setLabel('Word or phrase (2–40 characters)').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(2).setMaxLength(40).setPlaceholder('Enter a word or phrase');
  modal.addComponents(new ActionRowBuilder().addComponents(input));
  await interaction.showModal(modal);
}
export async function handleModalSubmit(interaction) {
  const action = interaction.customId.split(':')[2];
  const word = interaction.fields.getTextInputValue('word').trim().toLowerCase();
  if (word.length < 2 || word.length > 40) return interaction.reply({ content: 'Enter between 2 and 40 non-space characters.', ephemeral: true });
  const words = [...getGuildSettings(interaction.guildId).automod.blockedWords];
  if (action === 'add') {
    if (!words.includes(word)) words.push(word);
  } else if (action === 'remove') {
    const index = words.indexOf(word);
    if (index !== -1) words.splice(index, 1);
  } else return interaction.reply({ content: 'Unknown filter action. Run /filterword again.', ephemeral: true });
  await updateGuildSettings(interaction.guildId, { automod: { blockedWords: words } });
  await interaction.reply({ content: '✅ Filter phrase **' + word + '** ' + (action === 'add' ? 'added.' : 'removed if it existed.') + '\nRun /filterword to manage the updated list.', ephemeral: true });
}
