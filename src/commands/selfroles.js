import {
  SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType
} from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
import { getNameEmoji } from '../lib/channel-tools.js';

const MAX_SELF_ROLES = 25;
export const data = new SlashCommandBuilder()
  .setName('selfroles')
  .setDescription('Manage the roles members can choose for themselves.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
  .addSubcommand(s => s.setName('add').setDescription('Allow members to choose a role.')
    .addRoleOption(o => o.setName('role').setDescription('Role to make self-assignable').setRequired(true)))
  .addSubcommand(s => s.setName('remove').setDescription('Remove a role from the self-role list.')
    .addRoleOption(o => o.setName('role').setDescription('Role to remove').setRequired(true)))
  .addSubcommand(s => s.setName('panel').setDescription('Post the public self-role button panel.')
    .addChannelOption(o => o.setName('channel').setDescription('Where to post the panel').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)))
  .addSubcommand(s => s.setName('list').setDescription('Show the roles members can choose.'));

function roleIsSafe(role, guild) {
  const bot = guild.members.me;
  return role && role.id !== guild.id && !role.managed && bot?.permissions.has(PermissionFlagsBits.ManageRoles) && role.position < bot.roles.highest.position;
}
function makePanelRows(guild, roleIds) {
  const roles = roleIds.map(id => guild.roles.cache.get(id)).filter(role => role && roleIsSafe(role, guild)).slice(0, MAX_SELF_ROLES);
  const rows = [];
  for (let i = 0; i < roles.length; i += 5) {
    const row = new ActionRowBuilder();
    for (const role of roles.slice(i, i + 5)) {
      row.addComponents(new ButtonBuilder()
        .setCustomId('vanta:selfroles:toggle:' + role.id)
        .setLabel(role.name.slice(0, 80))
        .setEmoji(getNameEmoji(role.name))
        .setStyle(ButtonStyle.Secondary));
    }
    rows.push(row);
  }
  return { roles, rows };
}
export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Use this command inside a server.', ephemeral: true });
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)) return interaction.reply({ content: 'You need Manage Roles to configure self-roles.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  const settings = getGuildSettings(interaction.guildId);
  const current = Array.isArray(settings.selfRoles) ? settings.selfRoles : [];
  if (sub === 'add') {
    const role = interaction.options.getRole('role');
    if (!roleIsSafe(role, interaction.guild)) return interaction.reply({ content: 'Choose a normal role below VANTA’s highest role. VANTA also needs Manage Roles.', ephemeral: true });
    if (current.includes(role.id)) return interaction.reply({ content: role.name + ' is already in the self-role list.', ephemeral: true });
    if (current.length >= MAX_SELF_ROLES) return interaction.reply({ content: 'The self-role panel supports up to 25 roles. Remove one before adding another.', ephemeral: true });
    await updateGuildSettings(interaction.guildId, { selfRoles: [...current, role.id] });
    return interaction.reply({ content: 'Added **' + role.name + '**. Run /selfroles panel to publish or refresh the panel.', ephemeral: true });
  }
  if (sub === 'remove') {
    const role = interaction.options.getRole('role');
    if (!current.includes(role.id)) return interaction.reply({ content: 'That role is not in the self-role list.', ephemeral: true });
    await updateGuildSettings(interaction.guildId, { selfRoles: current.filter(id => id !== role.id) });
    return interaction.reply({ content: 'Removed **' + role.name + '** from the self-role list. Refresh the panel with /selfroles panel.', ephemeral: true });
  }
  if (sub === 'list') {
    const roles = current.map(id => interaction.guild.roles.cache.get(id)).filter(Boolean);
    return interaction.reply({ content: roles.length ? '**Members can choose:**\\n' + roles.map(role => getNameEmoji(role.name) + ' ' + role.name).join('\\n') : 'No self-roles configured yet. Use /selfroles add.', ephemeral: true });
  }
  if (!current.length) return interaction.reply({ content: 'Add at least one role first with /selfroles add.', ephemeral: true });
  const channel = interaction.options.getChannel('channel');
  if (!channel?.isTextBased() || !channel.send) return interaction.reply({ content: 'Choose a text channel.', ephemeral: true });
  const { roles, rows } = makePanelRows(interaction.guild, current);
  if (!roles.length) return interaction.reply({ content: 'None of the configured roles can currently be assigned. Check that VANTA’s role is above them.', ephemeral: true });
  const embed = new EmbedBuilder()
    .setColor(0x8B5CF6)
    .setTitle('VANTA • Choose your roles')
    .setDescription('Press a button to add or remove that role. You can come back and change your choices any time.');
  await channel.send({ embeds: [embed], components: rows });
  return interaction.reply({ content: 'Posted the self-role panel in ' + channel + '.', ephemeral: true });
}
export async function handleComponent(interaction) {
  if (!interaction.isButton()) return;
  const roleId = interaction.customId.split(':')[3];
  const role = await interaction.guild.roles.fetch(roleId).catch(() => null);
  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  const bot = interaction.guild.members.me;
  if (!role || !member) return interaction.reply({ content: 'That role or member could not be found. Ask an admin to refresh the self-role panel.', ephemeral: true });
  const allowed = getGuildSettings(interaction.guildId).selfRoles || [];
  if (!allowed.includes(role.id) || !roleIsSafe(role, interaction.guild)) return interaction.reply({ content: 'That role is no longer available for self-assignment.', ephemeral: true });
  if (!bot?.permissions.has(PermissionFlagsBits.ManageRoles) || role.position >= bot.roles.highest.position) return interaction.reply({ content: 'VANTA cannot manage that role right now. Ask an admin to check role permissions and hierarchy.', ephemeral: true });
  try {
    if (member.roles.cache.has(role.id)) {
      await member.roles.remove(role, 'Member toggled self-role through VANTA');
      return interaction.reply({ content: 'Removed ' + role.name + ' from your roles.', ephemeral: true });
    }
    await member.roles.add(role, 'Member selected self-role through VANTA');
    return interaction.reply({ content: 'Added ' + role.name + ' to your roles.', ephemeral: true });
  } catch (error) {
    return interaction.reply({ content: 'I could not update your role. Check VANTA’s Manage Roles permission and role position.', ephemeral: true });
  }
}
