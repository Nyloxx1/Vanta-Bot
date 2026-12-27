import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { classifyRole, findMissingDefaultRoles, getRoleGroupLabel, planRoleOrganization } from '../lib/role-organizer.js';

export const data = new SlashCommandBuilder()
  .setName('rolemanager')
  .setDescription('Organise existing roles and create missing starter roles.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
  .addSubcommand(s => s.setName('preview').setDescription('Preview the role order and missing starter roles.'))
  .addSubcommand(s => s.setName('organize').setDescription('Apply the suggested role order without changing permissions.'))
  .addSubcommand(s => s.setName('create-missing').setDescription('Create missing Admin, Moderator, Support, Verified and Member roles, then organise them.'));

async function getRoleContext(interaction) {
  if (!interaction.guild) throw new Error('Use this command inside a server.');
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)) throw new Error('You need Manage Roles to use the role organizer.');
  const botMember = await interaction.guild.members.fetchMe();
  if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) throw new Error('VANTA needs the Manage Roles permission.');
  await interaction.guild.roles.fetch();
  const roles = [...interaction.guild.roles.cache.values()];
  const editable = planRoleOrganization(roles, botMember.roles.highest.position);
  return { roles, editable, missing: findMissingDefaultRoles(roles) };
}

function previewText(editable, missing) {
  const groups = new Map();
  for (const role of editable) {
    const label = getRoleGroupLabel(classifyRole(role));
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(role.name);
  }
  const lines = [...groups.entries()].map(([label, names]) => '**' + label + '**\n' + names.slice(0, 8).map(name => '• ' + name).join('\n') + (names.length > 8 ? '\n• +' + (names.length - 8) + ' more' : ''));
  const missingLine = missing.length ? missing.map(role => role.name).join(', ') : 'None — the starter roles already exist.';
  return '**Suggested role order (top to bottom)**\n' + (lines.join('\n\n') || 'No editable roles found.') + '\n\n**Missing starter roles**\n' + missingLine + '\n\nRoles above VANTA’s highest role, @everyone and integration-managed roles are left untouched.';
}

async function applyRoleOrder(guild, editable) {
  if (!editable.length) return 0;
  const positions = editable.map((role, index) => ({ role: role.id, position: index + 1 }));
  await guild.roles.setPositions(positions, 'VANTA role organizer');
  return editable.length;
}

export async function execute(interaction) {
  try {
    await interaction.deferReply({ ephemeral: true });
    const { roles, editable, missing } = await getRoleContext(interaction);
    const sub = interaction.options.getSubcommand();
    if (sub === 'preview') return interaction.editReply(previewText(editable, missing));
    if (sub === 'organize') {
      const changed = await applyRoleOrder(interaction.guild, editable);
      return interaction.editReply('✅ Organised **' + changed + '** roles into a suggested hierarchy. Existing role permissions, colours and member assignments were not changed. Run /rolemanager preview to inspect the result.');
    }
    const created = [];
    for (const template of missing) {
      const role = await interaction.guild.roles.create({ name: template.name, color: template.color, permissions: [], mentionable: false, reason: 'VANTA starter role setup' });
      created.push(role.name);
    }
    await interaction.guild.roles.fetch();
    const botMember = await interaction.guild.members.fetchMe();
    const updatedRoles = [...interaction.guild.roles.cache.values()];
    const updatedEditable = planRoleOrganization(updatedRoles, botMember.roles.highest.position);
    const changed = await applyRoleOrder(interaction.guild, updatedEditable);
    const createdText = created.length ? created.map(name => '**' + name + '**').join(', ') : 'No roles needed to be created.';
    return interaction.editReply('✅ Created: ' + createdText + '\nOrganised **' + changed + '** roles.\n\n**Important:** new roles have no permissions. Configure permissions and assign members yourself. Existing roles and permissions were not overwritten.');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return interaction.editReply('Role organizer could not complete: ' + message);
  }
}