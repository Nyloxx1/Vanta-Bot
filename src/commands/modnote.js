import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { addModeratorNote, getModeratorNotes, removeModeratorNote } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('modnote')
  .setDescription('Store private staff notes about a member.')
  .addSubcommand(s => s.setName('add').setDescription('Add a private moderator note.')
    .addUserOption(o => o.setName('user').setDescription('Member the note is about').setRequired(true))
    .addStringOption(o => o.setName('note').setDescription('Private staff-only note').setRequired(true).setMaxLength(1000)))
  .addSubcommand(s => s.setName('list').setDescription('View private notes about a member.')
    .addUserOption(o => o.setName('user').setDescription('Member to look up').setRequired(true)))
  .addSubcommand(s => s.setName('remove').setDescription('Soft-delete a private moderator note.')
    .addStringOption(o => o.setName('note_id').setDescription('Note reference, e.g. NOTE-1234ABCD').setRequired(true).setMaxLength(13)));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Moderator notes are only available inside a server.', ephemeral: true });
  const canModerate = interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) === true;
  const canManageGuild = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) === true;
  if (!canModerate && !canManageGuild) return interaction.reply({ content: 'You need Moderate Members or Manage Server to use moderator notes.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  if (sub === 'remove') {
    const result = await removeModeratorNote(interaction.guildId, interaction.options.getString('note_id').trim(), interaction.user.id, canManageGuild);
    if (result.error === 'not-authorized') return interaction.reply({ content: 'You can only remove notes you authored. Manage Server is required to remove another moderator’s note.', ephemeral: true });
    if (result.error) return interaction.reply({ content: 'That active note could not be found in this server.', ephemeral: true });
    return interaction.reply({ content: 'Private note **' + result.noteId + '** was removed from active staff views. Its deletion reference and moderator are retained for accountability.', ephemeral: true });
  }
  const user = interaction.options.getUser('user');
  if (sub === 'add') {
    const note = await addModeratorNote({
      guildId: interaction.guildId,
      userId: user.id,
      moderatorId: interaction.user.id,
      note: interaction.options.getString('note')
    });
    return interaction.reply({ content: 'Private moderator note saved. Reference: **' + note.id + '**. The member is not notified.', ephemeral: true });
  }
  const notes = getModeratorNotes(interaction.guildId, user.id).slice(0, 10);
  if (!notes.length) return interaction.reply({ content: 'No private moderator notes are stored for ' + user.tag + '.', ephemeral: true });
  const embed = new EmbedBuilder().setColor(0x8B75D7).setTitle('Private staff notes • ' + user.tag)
    .setDescription(notes.map(note => '**' + note.id + '** • <@' + note.moderatorId + '> • <t:' + Math.floor(new Date(note.createdAt).getTime() / 1000) + ':R>\n' + note.note).join('\n\n'))
    .setFooter({ text: 'Visible only to staff using this command • Latest 10 notes' });
  return interaction.reply({ embeds: [embed], ephemeral: true });
}
