import {
  SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ActionRowBuilder, AttachmentBuilder,
  StringSelectMenuBuilder, ChannelSelectMenuBuilder, RoleSelectMenuBuilder,
  ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle,
  ChannelType,
} from 'discord.js';
import { listModules } from '../core/module-registry/registry.js';
import { getModuleSettingsSchema, getSettingDefinition, parseSettingValue, readSettingValue } from '../core/module-registry/settings.js';
import { getGuildModuleStates, getGuildSettings, setGuildModuleSetting, getModuleSettingHistory } from '../lib/store.js';
import { getDatabase } from '../infrastructure/database/connection.js';
import { randomUUID } from 'node:crypto';
import { getSetupWizardItems } from '../lib/setup-wizard.js';
import { createConfigurationBackup, parseConfigurationBackup, buildConfigurationImportPreview } from '../lib/configuration-backup.js';
import { applyGuildConfigurationImport } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('vanta')
  .setDescription('Configure, inspect and manage VANTA from Discord.')
  .addSubcommand(s => s.setName('overview').setDescription('Show VANTA status and server configuration overview.'))
  .addSubcommand(s => s.setName('setup').setDescription('Open the interactive VANTA server setup wizard.'))
  .addSubcommand(s => s.setName('panel').setDescription('Open interactive module settings.'))
  .addSubcommand(s => s.setName('modules').setDescription('View VANTA modules and whether they are enabled.'))
  .addSubcommand(s => s.setName('settings').setDescription('View the available settings for a module.').addStringOption(o => o.setName('module').setDescription('Module to inspect').setRequired(true).setAutocomplete(true)))
  .addSubcommand(s => s.setName('config').setDescription('Change a validated VANTA module setting.')
    .addStringOption(o => o.setName('module').setDescription('Module to configure').setRequired(true).setAutocomplete(true))
    .addStringOption(o => o.setName('setting').setDescription('Setting to change').setRequired(true).setAutocomplete(true))
    .addStringOption(o => o.setName('value').setDescription('New value: true/false, number, or ID').setRequired(true).setMaxLength(100)))
  .addSubcommand(s => s.setName('history').setDescription('View recent VANTA configuration changes.'))
  .addSubcommand(s => s.setName('diagnose').setDescription('Check VANTA database, permissions and module status.'))
  .addSubcommand(s => s.setName('help').setDescription('Show contextual help for the VANTA control centre.'))
  .addSubcommand(s => s.setName('search').setDescription('Find a VANTA command by name.').addStringOption(o => o.setName('command').setDescription('Search for a command').setRequired(true).setAutocomplete(true)))
  .addSubcommand(s => s.setName('export').setDescription('Download a portable backup of registered VANTA settings.'))
  .addSubcommand(s => s.setName('import').setDescription('Preview and import a VANTA settings backup.').addAttachmentOption(o => o.setName('file').setDescription('A vanta-config-backup.json file').setRequired(true)));

const pendingConfigurationImports = new Map();
const CONFIG_IMPORT_MAX_BYTES = 64 * 1024;
const CONFIG_IMPORT_TTL_MS = 5 * 60 * 1000;

function canManage(i) {
  return i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)
    || i.memberPermissions?.has(PermissionFlagsBits.Administrator)
    || i.guild?.ownerId === i.user.id;
}
function valueLabel(value, type) {
  if (value === null || value === undefined) return 'Not configured';
  if (type === 'channel') return '<#' + value + '>';
  if (type === 'role') return '<@&' + value + '>';
  return String(value);
}
function moduleById(id) { return listModules().find(module => module.id === id) ?? null; }

function setupPanel(guildId) {
  const items = getSetupWizardItems(getGuildSettings(guildId));
  const configured = items.filter(item => item.configured).length;
  const menu = new StringSelectMenuBuilder().setCustomId('vanta:vanta:setup-select')
    .setPlaceholder('Choose a setup item')
    .addOptions(items.map(item => ({
      label: item.label,
      value: item.moduleId + '|' + item.key,
      description: item.description.slice(0, 100),
    })));
  const close = new ButtonBuilder().setCustomId('vanta:vanta:setup-close')
    .setLabel('Close setup').setStyle(ButtonStyle.Secondary);
  return {
    embeds: [new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Server setup')
      .setDescription('Configure VANTA’s main server destinations and roles. Choose an item below to open the correct Discord picker. Nothing changes until you select and save a value.')
      .addFields(
        { name: 'Progress', value: configured + ' / ' + items.length + ' configured', inline: true },
        { name: 'Checklist', value: items.map(item => (item.configured ? '✅ ' : '⬜ ') + '**' + item.label + '**' + (item.configured ? ' — configured' : ' — needs setup')).join('\\n') },
      ).setFooter({ text: 'All changes are server-specific and recorded in configuration history.' })],
    components: [new ActionRowBuilder().addComponents(menu), new ActionRowBuilder().addComponents(close)],
  };
}

function mainPanel() {
  const modules = listModules().filter(module => getModuleSettingsSchema(module.id).length);
  const menu = new StringSelectMenuBuilder().setCustomId('vanta:vanta:panel-module')
    .setPlaceholder('Choose a module to configure')
    .addOptions(modules.slice(0, 25).map(module => ({
      label: module.name, value: module.id, description: module.description.slice(0, 90),
    })));
  return {
    embeds: [new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Configuration centre')
      .setDescription('Choose a module below to view and edit its registered settings. Changes are validated and recorded in configuration history.')
      .addFields({ name: 'Available modules', value: modules.map(module => '• ' + module.name).join('\n') || 'No configurable modules are registered.' })],
    components: [new ActionRowBuilder().addComponents(menu)],
  };
}
function modulePanel(guildId, moduleId) {
  const module = moduleById(moduleId);
  const definitions = getModuleSettingsSchema(moduleId);
  if (!module || !definitions.length) return { content: 'That module has no configurable settings.', embeds: [], components: [] };
  const current = getGuildSettings(guildId);
  const lines = definitions.map(definition => '**' + definition.key + '** · '
    + valueLabel(readSettingValue(current, definition), definition.type) + '\n' + definition.description);
  const settingMenu = new StringSelectMenuBuilder().setCustomId('vanta:vanta:panel-setting:' + moduleId)
    .setPlaceholder('Choose a setting to edit')
    .addOptions(definitions.slice(0, 25).map(definition => ({
      label: definition.key.slice(0, 100), value: definition.key, description: definition.description.slice(0, 100),
    })));
  const back = new ButtonBuilder().setCustomId('vanta:vanta:panel-back').setLabel('Back to modules').setStyle(ButtonStyle.Secondary);
  const close = new ButtonBuilder().setCustomId('vanta:vanta:panel-close').setLabel('Close').setStyle(ButtonStyle.Danger);
  return {
    embeds: [new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • ' + module.name)
      .setDescription(lines.join('\n\n')).setFooter({ text: 'Select a setting to edit it. Reset restores its registered default.' })],
    components: [new ActionRowBuilder().addComponents(settingMenu), new ActionRowBuilder().addComponents(back, close)],
  };
}
async function saveSetting(i, moduleId, key, value) {
  const definition = getSettingDefinition(moduleId, key);
  if (!definition) throw new Error('That setting is not registered.');
  const current = getGuildSettings(i.guildId);
  if (key === 'leveling.minXp' && value > current.leveling.maxXp) throw new Error('Minimum XP cannot be higher than the current maximum XP.');
  if (key === 'leveling.maxXp' && value < current.leveling.minXp) throw new Error('Maximum XP cannot be lower than the current minimum XP.');
  if (definition.type === 'channel' && value !== null) {
    const channel = await i.guild.channels.fetch(value).catch(() => null);
    if (!channel?.isTextBased()) throw new Error('Choose a text channel in this server.');
    const bot = i.guild.members.me ?? await i.guild.members.fetchMe().catch(() => null);
    if (!bot || !channel.permissionsFor(bot)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
      throw new Error('VANTA needs View Channel and Send Messages in that channel.');
    }
  }
  if (definition.type === 'role' && value !== null) {
    const role = await i.guild.roles.fetch(value).catch(() => null);
    const bot = i.guild.members.me ?? await i.guild.members.fetchMe().catch(() => null);
    if (!role || role.id === i.guildId || role.managed) throw new Error('Choose a normal, assignable server role.');
    if (!bot || role.position >= bot.roles.highest.position) throw new Error('Move VANTA’s highest role above the selected role first.');
  }
  const previous = readSettingValue(current, definition);
  await setGuildModuleSetting(i.guildId, moduleId, definition, value, i.user.id);
  return { previous, definition };
}

export async function autocomplete(interaction, client) {
  const focused = interaction.options.getFocused(true);
  const sub = interaction.options.getSubcommand();
  if (focused.name === 'command' && sub === 'search') {
    const query = focused.value.toLowerCase().replaceAll('/', '');
    const matches = [...client.commands.values()].map(command => ({ name: command.data.name, description: command.data.description }))
      .filter(command => !query || command.name.includes(query) || command.description.toLowerCase().includes(query))
      .slice(0, 25).map(command => ({ name: '/' + command.name + ' — ' + command.description.slice(0, 65), value: command.name }));
    return interaction.respond(matches);
  }
  if (focused.name === 'module') {
    const query = focused.value.toLowerCase();
    const matches = listModules().filter(module => module.id.includes(query) || module.name.toLowerCase().includes(query)).slice(0, 25);
    return interaction.respond(matches.map(module => ({ name: module.name, value: module.id })));
  }
  if (focused.name === 'setting') {
    const moduleId = interaction.options.getString('module');
    const query = focused.value.toLowerCase();
    const matches = getModuleSettingsSchema(moduleId)
      .filter(setting => setting.key.toLowerCase().includes(query) || setting.description.toLowerCase().includes(query)).slice(0, 25);
    return interaction.respond(matches.map(setting => ({ name: setting.key + ' — ' + setting.description.slice(0, 70), value: setting.key })));
  }
}

export async function execute(i, client) {
  if (!i.inGuild()) return i.reply({ content: 'Use VANTA control commands inside a server.', ephemeral: true });
  const sub = i.options.getSubcommand();
  if (['setup','panel','config','history','diagnose','export','import'].includes(sub) && !canManage(i)) {
    return i.reply({ content: 'You need Manage Server permission to use this control action.', ephemeral: true });
  }
  if (sub === 'overview') {
    const modules = listModules();
    const states = getGuildModuleStates(i.guildId);
    const enabled = modules.filter(module => module.alwaysEnabled || (states[module.id] ?? module.defaultEnabled)).length;
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Control centre')
      .setDescription('Manage VANTA directly in Discord. No website or dashboard is required.')
      .addFields(
        { name: 'Modules', value: enabled + ' / ' + modules.length + ' enabled', inline: true },
        { name: 'Commands', value: String(client.commands.size), inline: true },
        { name: 'Quick actions', value: '/vanta panel · /vanta setup · /vanta diagnose · /vanta history' },
      ).setFooter({ text: 'Configuration changes are permission-checked and recorded.' });
    return i.reply({ embeds: [embed], ephemeral: true });
  }
  if (sub === 'setup') return i.reply({ ...setupPanel(i.guildId), ephemeral: true });
  if (sub === 'panel') return i.reply({ ...mainPanel(), ephemeral: true });
  if (sub === 'help') {
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Control centre help')
      .setDescription('Manage VANTA inside Discord — no dashboard required.')
      .addFields(
        { name: '/vanta overview', value: 'Quick status and enabled module count.' },
        { name: '/vanta setup', value: 'Interactive setup wizard for welcome, logs, verification, applications, confessions and community channels/roles.' },
        { name: '/vanta panel', value: 'Interactive module and setting picker with reset controls.' },
        { name: '/vanta modules', value: 'See enabled modules.' },
        { name: '/vanta settings', value: 'Read the registered settings for a module.' },
        { name: '/vanta config', value: 'Change one setting directly using validated input.' },
        { name: '/vanta history', value: 'Review who changed settings and when.' },
        { name: '/vanta diagnose', value: 'Check database integrity, gateway, module configuration coverage, setup progress and bot permissions.' },
        { name: '/vanta search', value: 'Find a VANTA command by name.' },
        { name: '/vanta export', value: 'Download a portable JSON backup of registered boolean and numeric settings.' },
        { name: '/vanta import', value: 'Upload a backup, review its changes, then explicitly confirm or cancel the import.' },
      )], ephemeral: true });
  }
  if (sub === 'modules') {
    const states = getGuildModuleStates(i.guildId);
    const lines = listModules().map(module => {
      const enabled = module.alwaysEnabled || (states[module.id] ?? module.defaultEnabled);
      return (enabled ? '🟢' : '⚫') + ' **' + module.name + '** — ' + module.description;
    });
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Modules').setDescription(lines.join('\n'))], ephemeral: true });
  }
  if (sub === 'settings') {
    const moduleId = i.options.getString('module', true);
    const module = moduleById(moduleId);
    if (!module) return i.reply({ content: 'That module does not exist.', ephemeral: true });
    const current = getGuildSettings(i.guildId);
    const definitions = getModuleSettingsSchema(moduleId);
    if (!definitions.length) return i.reply({ content: 'No settings have been registered for ' + module.name + ' yet.', ephemeral: true });
    const lines = definitions.map(definition => '**' + definition.key + '** — ' + valueLabel(readSettingValue(current, definition), definition.type) + '\n' + definition.description);
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • ' + module.name + ' settings')
      .setDescription(lines.join('\n\n')).setFooter({ text: 'Use /vanta panel to edit settings interactively.' })], ephemeral: true });
  }
  if (sub === 'config') {
    const moduleId = i.options.getString('module', true);
    const key = i.options.getString('setting', true);
    const parsed = parseSettingValue(getSettingDefinition(moduleId, key), i.options.getString('value', true));
    if (!parsed.valid) return i.reply({ content: '❌ ' + parsed.error, ephemeral: true });
    try {
      const { previous, definition } = await saveSetting(i, moduleId, key, parsed.value);
      return i.reply({ content: '✅ Updated ' + moduleId + ' → ' + key + ' from ' + valueLabel(previous, definition.type) + ' to ' + valueLabel(parsed.value, definition.type) + '. Saved and recorded in VANTA history.', ephemeral: true });
    } catch (error) { return i.reply({ content: '❌ ' + error.message, ephemeral: true }); }
  }
  if (sub === 'export') {
    const backup = createConfigurationBackup(getGuildSettings(i.guildId));
    const file = new AttachmentBuilder(Buffer.from(JSON.stringify(backup, null, 2), 'utf8'), { name: 'vanta-config-backup.json' });
    return i.reply({
      content: 'Here is your VANTA configuration backup. Channel and role IDs are intentionally excluded because they are specific to each Discord server; configure those settings separately after importing.',
      files: [file],
      ephemeral: true,
    });
  }
  if (sub === 'import') {
    const attachment = i.options.getAttachment('file', true);
    if (attachment.size > CONFIG_IMPORT_MAX_BYTES) return i.reply({ content: 'That backup is too large. VANTA configuration backups must be 64 KB or smaller.', ephemeral: true });
    await i.deferReply({ ephemeral: true });
    try {
      const response = await fetch(attachment.url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Discord could not provide the uploaded file.');
      const declaredLength = Number(response.headers.get('content-length') || 0);
      if (declaredLength > CONFIG_IMPORT_MAX_BYTES) throw new Error('The uploaded backup exceeds the 64 KB size limit.');
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > CONFIG_IMPORT_MAX_BYTES) throw new Error('The uploaded backup exceeds the 64 KB size limit.');
      const backup = JSON.parse(bytes.toString('utf8'));
      const changes = parseConfigurationBackup(backup);
      const preview = buildConfigurationImportPreview(getGuildSettings(i.guildId), changes);
      if (!preview.changes.length) {
        return i.editReply('No changes are needed. All ' + preview.total + ' portable settings in this backup already match this server.');
      }
      const nonce = randomUUID().replaceAll('-', '').slice(0, 16);
      pendingConfigurationImports.set(nonce, {
        guildId: i.guildId,
        userId: i.user.id,
        changes,
        expiresAt: Date.now() + CONFIG_IMPORT_TTL_MS,
      });
      const summary = preview.changes.slice(0, 12).map(change =>
        '• **' + change.moduleId + '.' + change.key + '**: ' + String(change.previous) + ' → ' + String(change.value)
      );
      if (preview.changes.length > 12) summary.push('…and ' + (preview.changes.length - 12) + ' more changes.');
      const confirm = new ButtonBuilder().setCustomId('vanta:vanta:import-confirm:' + nonce).setLabel('Confirm import').setStyle(ButtonStyle.Success);
      const cancel = new ButtonBuilder().setCustomId('vanta:vanta:import-cancel:' + nonce).setLabel('Cancel').setStyle(ButtonStyle.Secondary);
      return i.editReply({
        content: '**VANTA configuration import preview**\n' + preview.changes.length + ' setting(s) will change; ' + preview.unchanged + ' already match.\n\n' + summary.join('\n') + '\n\nThis import only changes registered portable settings. It does not import channel/role IDs, member data, economy balances, moderation records or server content. The preview expires in 5 minutes.',
        components: [new ActionRowBuilder().addComponents(confirm, cancel)],
      });
    } catch (error) {
      return i.editReply('Could not preview this backup: ' + error.message);
    }
  }
  if (sub === 'history') {
    const history = getModuleSettingHistory(i.guildId, 10);
    const lines = history.map(entry => {
      const oldValue = entry.oldValue === null || entry.oldValue === undefined ? 'Not configured' : String(entry.oldValue);
      const nextValue = entry.newValue === null || entry.newValue === undefined ? 'Not configured' : String(entry.newValue);
      return '**' + entry.moduleId + '.' + entry.key + '** · <@' + entry.actorId + '>\n' + oldValue + ' → ' + nextValue + ' · <t:' + Math.floor(new Date(entry.createdAt).getTime() / 1000) + ':R>';
    });
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Configuration history')
      .setDescription(lines.join('\n\n') || 'No configuration changes have been recorded yet.')], ephemeral: true });
  }
  if (sub === 'diagnose') {
    let dbOk = false;
    let integrity = 'Unavailable';
    try {
      const database = getDatabase();
      dbOk = Boolean(database.prepare('SELECT 1 AS ok').get()?.ok);
      integrity = database.prepare('PRAGMA quick_check').get()?.quick_check ?? 'Unknown';
    } catch {}
    const modules = listModules();
    const states = getGuildModuleStates(i.guildId);
    const enabled = modules.filter(module => module.alwaysEnabled || (states[module.id] ?? module.defaultEnabled)).length;
    const configuredModules = modules.filter(module => getModuleSettingsSchema(module.id).length > 0).length;
    const setupItems = getSetupWizardItems(getGuildSettings(i.guildId));
    const setupComplete = setupItems.filter(item => item.configured).length;
    const botMember = i.guild.members.me ?? await i.guild.members.fetchMe().catch(() => null);
    const required = ['ViewChannel','SendMessages','EmbedLinks','ReadMessageHistory'];
    const missing = required.filter(permission => !botMember?.permissions.has(PermissionFlagsBits[permission]));
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Diagnostics')
      .addFields(
        { name: 'Database connection', value: dbOk ? 'Connected' : 'Unavailable', inline: true },
        { name: 'Database integrity', value: integrity === 'ok' ? 'Healthy' : String(integrity), inline: true },
        { name: 'Gateway ping', value: Number.isFinite(client.ws.ping) ? Math.round(client.ws.ping) + ' ms' : 'Not connected', inline: true },
        { name: 'Modules', value: enabled + ' / ' + modules.length + ' enabled', inline: true },
        { name: 'Settings schemas', value: configuredModules + ' / ' + modules.length + ' modules have registered settings', inline: true },
        { name: 'Server setup', value: setupComplete + ' / ' + setupItems.length + ' items configured', inline: true },
        { name: 'Bot permissions', value: missing.length ? 'Missing: ' + missing.join(', ') : 'Required basic permissions available' },
      )
      .setFooter({ text: 'Run /vanta setup to configure server destinations and roles.' });
    return i.reply({ embeds: [embed], ephemeral: true });
  }
  if (sub === 'search') {
    const name = i.options.getString('command', true);
    const command = client.commands.get(name);
    if (!command) return i.reply({ content: 'I could not find that command.', ephemeral: true });
    return i.reply({ content: '**/' + name + '** — ' + command.data.description + '\nUse /' + name + ' to run it.', ephemeral: true });
  }
}

export async function handleComponent(i) {
  if (!i.inGuild() || !canManage(i)) return i.reply({ content: 'You need Manage Server permission to edit VANTA settings.', ephemeral: true });
  const id = i.customId;
  if (id.startsWith('vanta:vanta:import-confirm:') || id.startsWith('vanta:vanta:import-cancel:')) {
    const [, , action, nonce] = id.split(':');
    const pending = pendingConfigurationImports.get(nonce);
    if (!pending || pending.guildId !== i.guildId || pending.userId !== i.user.id || pending.expiresAt < Date.now()) {
      pendingConfigurationImports.delete(nonce);
      return i.update({ content: 'This import preview has expired or belongs to another administrator. Upload the backup again to create a new preview.', embeds: [], components: [] });
    }
    pendingConfigurationImports.delete(nonce);
    if (action === 'import-cancel') return i.update({ content: 'Configuration import cancelled. No settings were changed.', embeds: [], components: [] });
    try {
      const result = await applyGuildConfigurationImport(i.guildId, pending.changes, i.user.id);
      return i.update({
        content: '✅ Import complete. Updated **' + result.changed + '** setting(s); **' + result.unchanged + '** already matched. All changes were saved together and recorded in /vanta history. Server-specific channel and role settings were left untouched.',
        embeds: [],
        components: [],
      });
    } catch (error) {
      return i.update({ content: '❌ Import was not applied: ' + error.message + '. No partial configuration import was saved.', embeds: [], components: [] });
    }
  }
  if (id === 'vanta:vanta:panel-module') return i.update(modulePanel(i.guildId, i.values[0]));
  if (id === 'vanta:vanta:panel-back') return i.update(mainPanel());
  if (id === 'vanta:vanta:panel-close') return i.update({ content: 'VANTA configuration panel closed.', embeds: [], components: [] });

  const parts = id.split(':');
  const action = parts[2];
  const moduleId = parts[3];
  const key = parts.slice(4).join(':');
  if (action === 'panel-setting') {
    const definition = getSettingDefinition(moduleId, i.values[0]);
    if (!definition) return i.reply({ content: 'That setting is no longer available.', ephemeral: true });
    if (definition.type === 'channel') {
      const picker = new ChannelSelectMenuBuilder().setCustomId('vanta:vanta:panel-channel:' + moduleId + ':' + definition.key)
        .setPlaceholder('Choose a text channel').setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setMinValues(1).setMaxValues(1);
      const reset = new ButtonBuilder().setCustomId('vanta:vanta:panel-reset:' + moduleId + ':' + definition.key).setLabel('Reset to default').setStyle(ButtonStyle.Secondary);
      return i.update({ content: 'Choose a destination channel for ' + definition.key + ', or reset it.', embeds: [], components: [new ActionRowBuilder().addComponents(picker), new ActionRowBuilder().addComponents(reset)] });
    }
    if (definition.type === 'role') {
      const picker = new RoleSelectMenuBuilder().setCustomId('vanta:vanta:panel-role:' + moduleId + ':' + definition.key)
        .setPlaceholder('Choose a server role').setMinValues(1).setMaxValues(1);
      const reset = new ButtonBuilder().setCustomId('vanta:vanta:panel-reset:' + moduleId + ':' + definition.key).setLabel('Reset to default').setStyle(ButtonStyle.Secondary);
      return i.update({ content: 'Choose a role for ' + definition.key + ', or reset it.', embeds: [], components: [new ActionRowBuilder().addComponents(picker), new ActionRowBuilder().addComponents(reset)] });
    }
    const current = readSettingValue(getGuildSettings(i.guildId), definition);
    const modal = new ModalBuilder().setCustomId('vanta:vanta:panel-modal:' + moduleId + ':' + definition.key).setTitle('Edit ' + definition.key.slice(0, 35));
    const input = new TextInputBuilder().setCustomId('value').setLabel(definition.key.slice(0, 45))
      .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(20)
      .setValue(String(current ?? definition.defaultValue ?? ''));
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return i.showModal(modal);
  }
  if (action === 'panel-channel' || action === 'panel-role') {
    const definition = getSettingDefinition(moduleId, key);
    if (!definition) return i.reply({ content: 'That setting is no longer available.', ephemeral: true });
    try {
      await saveSetting(i, moduleId, key, i.values[0]);
      return i.update(modulePanel(i.guildId, moduleId));
    } catch (error) { return i.reply({ content: '❌ ' + error.message, ephemeral: true }); }
  }
  if (action === 'panel-reset') {
    const definition = getSettingDefinition(moduleId, key);
    if (!definition) return i.reply({ content: 'That setting is no longer available.', ephemeral: true });
    try {
      await saveSetting(i, moduleId, key, definition.defaultValue);
      return i.update(modulePanel(i.guildId, moduleId));
    } catch (error) { return i.reply({ content: '❌ ' + error.message, ephemeral: true }); }
  }
}

export async function handleModalSubmit(i) {
  if (!i.inGuild() || !canManage(i)) return i.reply({ content: 'You need Manage Server permission to edit VANTA settings.', ephemeral: true });
  const parts = i.customId.split(':');
  if (parts[2] !== 'panel-modal') return;
  const moduleId = parts[3];
  const key = parts.slice(4).join(':');
  const parsed = parseSettingValue(getSettingDefinition(moduleId, key), i.fields.getTextInputValue('value'));
  if (!parsed.valid) return i.reply({ content: '❌ ' + parsed.error, ephemeral: true });
  try {
    await saveSetting(i, moduleId, key, parsed.value);
    return i.reply({ content: '✅ Saved ' + key + '. The change is recorded in /vanta history.', ephemeral: true });
  } catch (error) { return i.reply({ content: '❌ ' + error.message, ephemeral: true }); }
}
