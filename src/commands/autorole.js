import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('autorole')
  .setDescription('Configure the role VANTA gives new members.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addRoleOption(option => option.setName('role').setDescription('Role to give new members'))
  .addBooleanOption(option => option.setName('disable').setDescription('Disable automatic roles'));

export async function execute(interaction) {
  const role = interaction.options.getRole('role');
  const disable = interaction.options.getBoolean('disable') ?? false;
  if (role && disable) return interaction.reply({ content: 'Choose a role or disable autorole, not both.', ephemeral: true });
  if (role) {
    const botMember = interaction.guild.members.me;
    const botTop = botMember?.roles.highest;
    if (!botMember?.permissions.has(PermissionFlagsBits.ManageRoles)) return interaction.reply({ content: 'I need the Manage Roles permission to assign an automatic role.', ephemeral: true });
    if (role.id === interaction.guildId || role.managed || !botTop || role.position >= botTop.position) {
      return interaction.reply({ content: 'Choose a normal role below VANTA’s highest role.', ephemeral: true });
    }
    await updateGuildSettings(interaction.guildId, { autoroleRoleId: role.id });
    return interaction.reply({ content: 'New members will receive ' + role + '.', ephemeral: true });
  }
  if (disable) {
    await updateGuildSettings(interaction.guildId, { autoroleRoleId: null });
    return interaction.reply({ content: 'Automatic roles have been disabled.', ephemeral: true });
  }
  const current = getGuildSettings(interaction.guildId).autoroleRoleId;
  return interaction.reply({ content: current ? 'Current autorole: <@&' + current + '>.' : 'Autorole is not configured. Use /autorole role to set one.', ephemeral: true });
}
