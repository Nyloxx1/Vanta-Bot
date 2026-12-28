import { EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import {
  createAutomationWorkflow,
  getAutomationWorkflows,
  getAutomationWorkflow,
  setAutomationWorkflowEnabled,
  getAutomationRuns,
} from '../lib/store.js';
import { buildAutomationPreview } from '../lib/automation-system.js';
import { AUTOMATION_TEMPLATES, getAutomationTemplate, buildTemplateWorkflow } from '../lib/automation-templates.js';
import { durationToMs, DURATION_UNIT_CHOICES } from '../lib/time-input.js';

const templateChoices = AUTOMATION_TEMPLATES.map(({ id, name }) => ({ name, value: id }));

export const data = new SlashCommandBuilder()
  .setName('automation')
  .setDescription('Create and manage safe server automation workflows.')
  .addSubcommand(s => s.setName('templates').setDescription('Browse ready-made VANTA automation templates.'))
  .addSubcommand(s => s.setName('use-template').setDescription('Create a workflow from a ready-made template.')
    .addStringOption(o => o.setName('template').setDescription('Choose a template').setRequired(true).addChoices(...templateChoices))
    .addChannelOption(o => o.setName('channel').setDescription('Channel where VANTA sends the message').setRequired(true))
    .addStringOption(o => o.setName('message').setDescription('Optional custom message; leave blank to use the template').setMaxLength(1800))
    .addStringOption(o => o.setName('keyword').setDescription('Optional keyword override for keyword templates').setMaxLength(80))
    .addIntegerOption(o => o.setName('run_in').setDescription('How long until the scheduled workflow runs (max 365 days)').setMinValue(1).setMaxValue(525600))
    .addStringOption(o => o.setName('run_unit').setDescription('Time unit for run_in').addChoices(...DURATION_UNIT_CHOICES)))
  .addSubcommand(s => s.setName('create').setDescription('Create a disabled automation workflow.')
    .addStringOption(o => o.setName('trigger').setDescription('What starts the workflow').setRequired(true)
      .addChoices({ name: 'Keyword in a message', value: 'keyword' }, { name: 'Member joins', value: 'member_join' }, { name: 'One-time scheduled', value: 'scheduled' }))
    .addStringOption(o => o.setName('action').setDescription('Approved workflow action').setRequired(true).addChoices({ name: 'Send a message', value: 'send_message' }, { name: 'Assign a role when a member joins', value: 'assign_role' }))
    .addChannelOption(o => o.setName('channel').setDescription('Required for send_message actions'))
    .addStringOption(o => o.setName('message').setDescription('Required for send_message actions (no mass mentions)').setMaxLength(1800))
    .addRoleOption(o => o.setName('role').setDescription('Required for assign_role actions'))
    .addStringOption(o => o.setName('keyword').setDescription('Required for the keyword trigger').setMaxLength(80))
    .addIntegerOption(o => o.setName('run_in').setDescription('How long until the scheduled workflow runs (max 365 days)').setMinValue(1).setMaxValue(525600))
    .addStringOption(o => o.setName('run_unit').setDescription('Time unit for run_in').addChoices(...DURATION_UNIT_CHOICES)))
  .addSubcommand(s => s.setName('list').setDescription('List this server’s automation workflows.'))
  .addSubcommand(s => s.setName('test').setDescription('Preview a workflow without running its action.')
    .addStringOption(o => o.setName('id').setDescription('Workflow ID').setRequired(true).setMaxLength(20)))
  .addSubcommand(s => s.setName('enable').setDescription('Approve and enable a workflow.')
    .addStringOption(o => o.setName('id').setDescription('Workflow ID').setRequired(true).setMaxLength(20)))
  .addSubcommand(s => s.setName('disable').setDescription('Pause a workflow.')
    .addStringOption(o => o.setName('id').setDescription('Workflow ID').setRequired(true).setMaxLength(20)))
  .addSubcommand(s => s.setName('history').setDescription('View recent workflow executions.')
    .addStringOption(o => o.setName('id').setDescription('Workflow ID').setRequired(true).setMaxLength(20)));

function canManage(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)
    || interaction.guild?.ownerId === interaction.user.id;
}

function parseScheduledTime(amount, unit) {
  const durationMs = durationToMs(amount, unit, 365);
  return durationMs ? Date.now() + durationMs : null;
}

async function createFromTemplate(interaction) {
  if (!canManage(interaction)) return interaction.reply({ content: 'You need Manage Server to create automation workflows.', ephemeral: true });
  const template = getAutomationTemplate(interaction.options.getString('template'));
  const channel = interaction.options.getChannel('channel');
  const message = interaction.options.getString('message')?.trim() || '';
  const keyword = interaction.options.getString('keyword')?.trim() || '';
  const runIn = interaction.options.getInteger('run_in');
  const runUnit = interaction.options.getString('run_unit');
  const runAt = template?.triggerType === 'scheduled' ? parseScheduledTime(runIn, runUnit) : null;
  if (!channel?.isTextBased() || !channel.permissionsFor(interaction.guild.members.me)?.has(['ViewChannel', 'SendMessages'])) {
    return interaction.reply({ content: 'Choose a text channel where VANTA has View Channel and Send Messages.', ephemeral: true });
  }
  if (template?.triggerType === 'scheduled' && !Number.isFinite(runAt)) {
    return interaction.reply({ content: 'This scheduled template needs a valid run_in amount and run_unit (minutes, hours or days), up to 365 days from now.', ephemeral: true });
  }
  if (template?.triggerType !== 'scheduled' && (runIn !== null || runUnit !== null)) {
    return interaction.reply({ content: 'Only scheduled templates use run_in and run_unit. Remove those options and try again.', ephemeral: true });
  }
  if (template?.triggerType !== 'keyword' && keyword) {
    return interaction.reply({ content: 'Only keyword templates use the keyword option.', ephemeral: true });
  }
  try {
    const input = buildTemplateWorkflow(template, {
      guildId: interaction.guildId,
      ownerId: interaction.user.id,
      channelId: channel.id,
      message,
      keyword,
      runAt,
    });
    const workflow = await createAutomationWorkflow(input);
    const preview = buildAutomationPreview(workflow);
    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x9b6dff).setTitle('Template created · ' + workflow.id)
        .setDescription('**' + template.name + '**\n' + template.description)
        .addFields({ name: 'Trigger', value: preview.trigger }, { name: 'Destination', value: '<#' + workflow.channelId + '>' }, { name: 'Message preview', value: preview.message }, { name: 'Status', value: 'Paused — nothing will run until you enable it.' })],
      content: 'Review it with /automation test, then use /automation enable when you are ready.',
      ephemeral: true,
    });
  } catch (error) {
    return interaction.reply({ content: error.message || 'That template could not be created.', ephemeral: true });
  }
}

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Automation is only available inside a server.', ephemeral: true });
  const sub = interaction.options.getSubcommand();

  if (sub === 'templates') {
    const lines = AUTOMATION_TEMPLATES.map(t => '**' + t.name + '** · `' + t.id + '`\n' + t.description + ' · Trigger: ' + t.triggerType.replace('_', ' '));
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x9b6dff).setTitle('VANTA Automation Templates')
      .setDescription(lines.join('\n\n'))
      .setFooter({ text: 'Use /automation use-template to preview and customise one.' })], ephemeral: true });
  }
  if (sub === 'use-template') return createFromTemplate(interaction);

  if (sub === 'list') {
    const workflows = getAutomationWorkflows(interaction.guildId);
    if (!workflows.length) return interaction.reply({ content: 'No workflows yet. Use /automation templates to browse ready-made workflows.', ephemeral: true });
    const lines = workflows.slice(0, 20).map(w => '**' + w.id + '** · ' + (w.enabled ? '🟢 Enabled' : '⏸️ Paused') + '\nTrigger: ' + w.triggerType + (w.keyword ? ' · "' + w.keyword + '"' : '') + ' · Action: ' + (w.actionType === 'assign_role' ? 'assign <@&' + w.roleId + '>' : 'send message to <#' + w.channelId + '>'));
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x9b6dff).setTitle('VANTA Automations').setDescription(lines.join('\n\n'))], ephemeral: true });
  }

  const id = sub === 'create' ? null : interaction.options.getString('id').trim().toUpperCase();
  if (sub === 'create') {
    if (!canManage(interaction)) return interaction.reply({ content: 'You need Manage Server to create automation workflows.', ephemeral: true });
    const triggerType = interaction.options.getString('trigger');
    const actionType = interaction.options.getString('action');
    const channel = interaction.options.getChannel('channel');
    const message = interaction.options.getString('message')?.trim() || '';
    const role = interaction.options.getRole('role');
    const keyword = interaction.options.getString('keyword')?.trim() || '';
    const runIn = interaction.options.getInteger('run_in');
    const runUnit = interaction.options.getString('run_unit');
    const runAt = triggerType === 'scheduled' ? parseScheduledTime(runIn, runUnit) : null;
    if (triggerType === 'keyword' && !keyword) return interaction.reply({ content: 'The keyword trigger requires the keyword option.', ephemeral: true });
    if (triggerType === 'scheduled' && !Number.isFinite(runAt)) return interaction.reply({ content: 'The scheduled trigger requires a valid run_in amount and run_unit (minutes, hours or days), up to 365 days from now.', ephemeral: true });
    if (triggerType !== 'scheduled' && (runIn !== null || runUnit !== null)) return interaction.reply({ content: 'Only scheduled workflows use run_in and run_unit.', ephemeral: true });
    let channelId = null, roleId = null;
    if (actionType === 'send_message') {
      if (!channel?.isTextBased() || !channel.permissionsFor(interaction.guild.members.me)?.has(['ViewChannel', 'SendMessages'])) return interaction.reply({ content: 'Choose a text channel where VANTA has View Channel and Send Messages.', ephemeral: true });
      if (!message) return interaction.reply({ content: 'The send_message action requires a message.', ephemeral: true });
      if (role) return interaction.reply({ content: 'Remove the role option for send_message actions.', ephemeral: true });
      channelId = channel.id;
    } else {
      if (triggerType !== 'member_join') return interaction.reply({ content: 'Role assignment is only available for the member_join trigger.', ephemeral: true });
      const bot = interaction.guild.members.me ?? await interaction.guild.members.fetchMe().catch(() => null);
      if (!role || role.id === interaction.guild.id || role.managed || !bot?.permissions.has(PermissionFlagsBits.ManageRoles) || role.position >= bot.roles.highest.position) {
        return interaction.reply({ content: 'Choose an assignable role below VANTA’s highest role; VANTA needs Manage Roles.', ephemeral: true });
      }
      if (channel || message) return interaction.reply({ content: 'Remove channel and message options for assign_role actions.', ephemeral: true });
      roleId = role.id;
    }
    try {
      const workflow = await createAutomationWorkflow({ guildId: interaction.guildId, ownerId: interaction.user.id, triggerType, keyword, channelId, message, runAt, actionType, roleId });
      const preview = buildAutomationPreview(workflow);
      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(0x9b6dff).setTitle('Automation created · ' + workflow.id)
          .addFields({ name: 'Trigger', value: preview.trigger }, { name: 'Action', value: preview.action }, { name: 'Message', value: preview.message }, { name: 'Approval', value: preview.approval })],
        content: 'This workflow is paused by default. Review it, then use /automation test and /automation enable.',
        ephemeral: true,
      });
    } catch (error) {
      return interaction.reply({ content: error.message || 'That workflow could not be created.', ephemeral: true });
    }
  }

  const workflow = getAutomationWorkflow(interaction.guildId, id);
  if (!workflow) return interaction.reply({ content: 'I could not find that workflow in this server.', ephemeral: true });
  if (sub === 'test') {
    const preview = buildAutomationPreview(workflow);
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('Dry run · ' + workflow.id)
      .addFields({ name: 'Would trigger when', value: preview.trigger }, { name: 'Would do', value: preview.action }, { name: 'Message', value: preview.message }, { name: 'Status', value: workflow.enabled ? 'Enabled (test did not execute it)' : 'Paused (test did not execute it)' })], ephemeral: true });
  }
  if (sub === 'history') {
    const runs = getAutomationRuns(interaction.guildId, id);
    if (!runs.length) return interaction.reply({ content: 'No execution history for that workflow yet.', ephemeral: true });
    const lines = runs.slice(0, 10).map(run => '<t:' + Math.floor(run.createdAt / 1000) + ':R> · ' + run.status + ' · ' + run.trigger + (run.error ? '\\n' + run.error : ''));
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x9b6dff).setTitle('Automation history · ' + id).setDescription(lines.join('\n'))], ephemeral: true });
  }
  if (!canManage(interaction)) return interaction.reply({ content: 'You need Manage Server to enable or pause workflows.', ephemeral: true });
  const enabled = sub === 'enable';
  if (enabled && workflow.actionType === 'assign_role') {
    const role = await interaction.guild.roles.fetch(workflow.roleId).catch(() => null);
    const bot = interaction.guild.members.me ?? await interaction.guild.members.fetchMe().catch(() => null);
    if (!role || role.id === interaction.guild.id || role.managed || !bot?.permissions.has(PermissionFlagsBits.ManageRoles) || role.position >= bot.roles.highest.position) {
      return interaction.reply({ content: 'This role can no longer be assigned. Check that it exists, is not managed, is below VANTA’s highest role and that VANTA has Manage Roles.', ephemeral: true });
    }
  }
  await setAutomationWorkflowEnabled(interaction.guildId, id, enabled);
  return interaction.reply({ content: enabled ? '✅ Workflow ' + id + ' is enabled. This is the explicit approval to let it run.' : '⏸️ Workflow ' + id + ' has been paused.', ephemeral: true });
}
