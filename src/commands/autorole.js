import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, RoleSelectMenuBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('autorole').setDescription('Open the automatic-role settings panel.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
function panel(guild) {
  const current = getGuildSettings(guild.id).autoroleRoleId;
  return new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Automatic role').setDescription('Choose the role VANTA should assign to new members.\n\nCurrent role: ' + (current ? '<@&' + current + '>' : 'Disabled') + '\nThe bot must have Manage Roles and its highest role must be above the selected role.');
}
export async function execute(interaction) {
  const row = new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId('vanta:autorole:role').setPlaceholder('Choose a role for new members').setMinValues(1).setMaxValues(1));
  const buttons = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('vanta:autorole:disable').setLabel('Disable autorole').setStyle(ButtonStyle.Danger));
  await interaction.reply({ embeds: [panel(interaction.guild)], components: [row, buttons], ephemeral: true });
}
export async function handleComponent(interaction) {
  if (interaction.isButton()) {
    await updateGuildSettings(interaction.guildId, { autoroleRoleId: null });
    return interaction.update({ content: 'Automatic roles have been disabled.', embeds: [], components: [] });
  }
  const roleId = interaction.values[0];
  const role = await interaction.guild.roles.fetch(roleId).catch(() => null);
  const botMember = interaction.guild.members.me;
  if (!role || !botMember?.permissions.has(PermissionFlagsBits.ManageRoles) || role.id === interaction.guildId || role.managed || role.position >= botMember.roles.highest.position) {
    return interaction.reply({ content: 'Choose a normal role below VANTA’s highest role. VANTA also needs Manage Roles.', ephemeral: true });
  }
  await updateGuildSettings(interaction.guildId, { autoroleRoleId: role.id });
  await interaction.update({ content: '✅ New members will receive ' + role + '.', embeds: [], components: [] });
}
