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
    .addStringOption(o => o.setName('run_at').setDescription('Required for scheduled templates; ISO date with timezone').setMaxLength(40)))
  .addSubcommand(s => s.setName('create').setDescription('Create a disabled automation workflow.')
    .addStringOption(o => o.setName('trigger').setDescription('What starts the workflow').setRequired(true)
      .addChoices({ name: 'Keyword in a message', value: 'keyword' }, { name: 'Member joins', value: 'member_join' }, { name: 'One-time scheduled', value: 'scheduled' }))
    .addChannelOption(o => o.setName('channel').setDescription('Channel where VANTA sends the message').setRequired(true))
    .addStringOption(o => o.setName('message').setDescription('Message to send (no mass mentions)').setRequired(true).setMaxLength(1800))
    .addStringOption(o => o.setName('keyword').setDescription('Required for the keyword trigger').setMaxLength(80))
    .addStringOption(o => o.setName('run_at').setDescription('Required for scheduled trigger; ISO date with timezone').setMaxLength(40)))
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

function parseScheduledTime(input) {
  const hasTimezone = /(?:Z|[+-]\\d{2}:\\d{2})$/i.test(input);
  return hasTimezone ? Date.parse(input) : null;
}

async function createFromTemplate(interaction) {
  if (!canManage(interaction)) return interaction.reply({ content: 'You need Manage Server to create automation workflows.', ephemeral: true });
  const template = getAutomationTemplate(interaction.options.getString('template'));
  const channel = interaction.options.getChannel('channel');
  const message = interaction.options.getString('message')?.trim() || '';
  const keyword = interaction.options.getString('keyword')?.trim() || '';
  const runAtInput = interaction.options.getString('run_at')?.trim() || '';
  const runAt = template?.triggerType === 'scheduled' ? parseScheduledTime(runAtInput) : null;
  if (!channel?.isTextBased() || !channel.permissionsFor(interaction.guild.members.me)?.has(['ViewChannel', 'SendMessages'])) {
    return interaction.reply({ content: 'Choose a text channel where VANTA has View Channel and Send Messages.', ephemeral: true });
  }
  if (template?.triggerType === 'scheduled' && !Number.isFinite(runAt)) {
    return interaction.reply({ content: 'This template needs run_at as a future ISO date with an explicit timezone, for example 2027-01-02T18:00:00+08:00.', ephemeral: true });
  }
  if (template?.triggerType !== 'scheduled' && runAtInput) {
    return interaction.reply({ content: 'Only scheduled templates use run_at. Remove that option and try again.', ephemeral: true });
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
    const lines = workflows.slice(0, 20).map(w => '**' + w.id + '** · ' + (w.enabled ? '🟢 Enabled' : '⏸️ Paused') + '\nTrigger: ' + w.triggerType + (w.keyword ? ' · "' + w.keyword + '"' : '') + ' · Action: send message to <#' + w.channelId + '>');
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x9b6dff).setTitle('VANTA Automations').setDescription(lines.join('\n\n'))], ephemeral: true });
  }

  const id = sub === 'create' ? null : interaction.options.getString('id').trim().toUpperCase();
  if (sub === 'create') {
    if (!canManage(interaction)) return interaction.reply({ content: 'You need Manage Server to create automation workflows.', ephemeral: true });
    const triggerType = interaction.options.getString('trigger');
    const channel = interaction.options.getChannel('channel');
    const message = interaction.options.getString('message').trim();
    const keyword = interaction.options.getString('keyword')?.trim() || '';
    const runAtInput = interaction.options.getString('run_at')?.trim() || '';
    const runAt = triggerType === 'scheduled' ? parseScheduledTime(runAtInput) : null;
    if (!channel?.isTextBased() || !channel.permissionsFor(interaction.guild.members.me)?.has(['ViewChannel', 'SendMessages'])) {
      return interaction.reply({ content: 'Choose a text channel where VANTA has View Channel and Send Messages.', ephemeral: true });
    }
    if (triggerType === 'keyword' && !keyword) return interaction.reply({ content: 'The keyword trigger requires the keyword option.', ephemeral: true });
    if (triggerType === 'scheduled' && !Number.isFinite(runAt)) return interaction.reply({ content: 'The scheduled trigger requires run_at as a future ISO date with an explicit timezone.', ephemeral: true });
    if (triggerType !== 'scheduled' && runAtInput) return interaction.reply({ content: 'Only scheduled workflows use run_at.', ephemeral: true });
    try {
      const workflow = await createAutomationWorkflow({ guildId: interaction.guildId, ownerId: interaction.user.id, triggerType, keyword, channelId: channel.id, message, runAt, actionType: 'send_message' });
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
  await setAutomationWorkflowEnabled(interaction.guildId, id, enabled);
  return interaction.reply({ content: enabled ? '✅ Workflow ' + id + ' is enabled. This is the explicit approval to let it run.' : '⏸️ Workflow ' + id + ' has been paused.', ephemeral: true });
}
