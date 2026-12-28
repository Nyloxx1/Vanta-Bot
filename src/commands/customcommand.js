import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { createCustomCommand, getCustomCommands, deleteCustomCommand } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('customcommand')
  .setDescription('Create safe, text-only server commands.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(s => s.setName('create').setDescription('Create a custom !command.')
    .addStringOption(o => o.setName('name').setDescription('Name without ! (2–24 characters)').setRequired(true).setMinLength(2).setMaxLength(24))
    .addStringOption(o => o.setName('response').setDescription('Response text; supports approved placeholders').setRequired(true).setMaxLength(1800)))
  .addSubcommand(s => s.setName('delete').setDescription('Delete a custom command.')
    .addStringOption(o => o.setName('name').setDescription('Command name without !').setRequired(true).setMaxLength(24)))
  .addSubcommand(s => s.setName('list').setDescription('List custom commands in this server.'));

export async function execute(i) {
  if (!i.inGuild()) return i.reply({ content: 'Custom commands are only available inside a server.', ephemeral: true });
  if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return i.reply({ content: 'You need Manage Server to manage custom commands.', ephemeral: true });
  const action = i.options.getSubcommand();
  if (action === 'create') {
    const result = await createCustomCommand({ guildId: i.guildId, createdBy: i.user.id, name: i.options.getString('name', true), response: i.options.getString('response', true) });
    if (result.error === 'name-taken') return i.reply({ content: 'That custom command already exists.', ephemeral: true });
    if (result.error === 'limit-reached') return i.reply({ content: 'This server has reached the limit of 25 custom commands.', ephemeral: true });
    if (result.error) return i.reply({ content: 'Use a name starting with a letter, 2–24 characters, and avoid @everyone/@here in the response.', ephemeral: true });
    return i.reply({ content: '✅ Created **!' + result.command.name + '**. Members can run it by sending `!' + result.command.name + '` in a server channel.', ephemeral: true });
  }
  if (action === 'delete') {
    const removed = await deleteCustomCommand(i.guildId, i.options.getString('name', true));
    return i.reply({ content: removed ? 'Deleted **!' + removed.name + '**.' : 'That custom command was not found.', ephemeral: true });
  }
  const commands = getCustomCommands(i.guildId);
  return i.reply({ content: commands.length ? '**Custom commands (' + commands.length + '/25)**\n' + commands.map(item => '`!' + item.name + '`').join(', ') : 'No custom commands have been created yet.', ephemeral: true });
}
