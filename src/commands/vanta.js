import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { listModules } from '../core/module-registry/registry.js';
import { getModuleSettingsSchema, getSettingDefinition, parseSettingValue, readSettingValue } from '../core/module-registry/settings.js';
import { getGuildModuleStates, getGuildSettings, setGuildModuleSetting, getModuleSettingHistory } from '../lib/store.js';
import { getDatabase } from '../infrastructure/database/connection.js';

export const data = new SlashCommandBuilder()
  .setName('vanta')
  .setDescription('Configure, inspect and manage VANTA from Discord.')
  .addSubcommand(s => s.setName('overview').setDescription('Show VANTA status and server configuration overview.'))
  .addSubcommand(s => s.setName('modules').setDescription('View VANTA modules and whether they are enabled.'))
  .addSubcommand(s => s.setName('settings').setDescription('View the available settings for a module.').addStringOption(o => o.setName('module').setDescription('Module to inspect').setRequired(true).setAutocomplete(true)))
  .addSubcommand(s => s.setName('config').setDescription('Change a validated VANTA module setting.')
    .addStringOption(o => o.setName('module').setDescription('Module to configure').setRequired(true).setAutocomplete(true))
    .addStringOption(o => o.setName('setting').setDescription('Setting to change').setRequired(true).setAutocomplete(true))
    .addStringOption(o => o.setName('value').setDescription('New value: true/false, number, or channel ID/mention').setRequired(true).setMaxLength(100)))
  .addSubcommand(s => s.setName('history').setDescription('View recent VANTA configuration changes.'))
  .addSubcommand(s => s.setName('diagnose').setDescription('Check VANTA database, permissions and module status.'))
  .addSubcommand(s => s.setName('search').setDescription('Find a VANTA command by name.').addStringOption(o => o.setName('command').setDescription('Search for a command').setRequired(true).setAutocomplete(true)));

function canManage(i) {
  return i.memberPermissions?.has(PermissionFlagsBits.ManageGuild) || i.memberPermissions?.has(PermissionFlagsBits.Administrator) || i.guild?.ownerId === i.user.id;
}
function valueLabel(value, type) {
  if (value === null || value === undefined) return 'Not configured';
  return type === 'channel' ? '<#' + value + '>' : String(value);
}
function moduleById(id) { return listModules().find(module => module.id === id) ?? null; }

export async function autocomplete(interaction, client) {
  const focused = interaction.options.getFocused(true);
  const sub = interaction.options.getSubcommand();
  if (focused.name === 'command' && sub === 'search') {
    const query = focused.value.toLowerCase().replaceAll('/', '');
    const matches = [...client.commands.values()].map(command => ({ name: command.data.name, description: command.data.description }))
      .filter(command => !query || command.name.includes(query) || command.description.toLowerCase().includes(query)).slice(0, 25)
      .map(command => ({ name: '/' + command.name + ' — ' + command.description.slice(0, 65), value: command.name }));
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
    const matches = getModuleSettingsSchema(moduleId).filter(setting => setting.key.toLowerCase().includes(query) || setting.description.toLowerCase().includes(query)).slice(0, 25);
    return interaction.respond(matches.map(setting => ({ name: setting.key + ' — ' + setting.description.slice(0, 70), value: setting.key })));
  }
}

export async function execute(i, client) {
  if (!i.inGuild()) return i.reply({ content: 'Use VANTA control commands inside a server.', ephemeral: true });
  const sub = i.options.getSubcommand();
  if (['config','history','diagnose'].includes(sub) && !canManage(i)) return i.reply({ content: 'You need Manage Server permission to use this control action.', ephemeral: true });

  if (sub === 'overview') {
    const modules = listModules();
    const states = getGuildModuleStates(i.guildId);
    const enabled = modules.filter(module => module.alwaysEnabled || (states[module.id] ?? module.defaultEnabled)).length;
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Control centre')
      .setDescription('Manage VANTA directly in Discord. No website or dashboard is required.')
      .addFields(
        { name: 'Modules', value: enabled + ' / ' + modules.length + ' enabled', inline: true },
        { name: 'Commands', value: String(client.commands.size), inline: true },
        { name: 'Quick actions', value: '/vanta modules · /vanta settings · /vanta config · /vanta diagnose' },
      ).setFooter({ text: 'Configuration changes are permission-checked and recorded.' });
    return i.reply({ embeds: [embed], ephemeral: true });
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
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • ' + module.name + ' settings').setDescription(lines.join('\n\n')).setFooter({ text: 'Use /vanta config to change a setting.' })], ephemeral: true });
  }

  if (sub === 'config') {
    const moduleId = i.options.getString('module', true);
    const key = i.options.getString('setting', true);
    const raw = i.options.getString('value', true);
    const module = moduleById(moduleId);
    const definition = getSettingDefinition(moduleId, key);
    if (!module || !definition) return i.reply({ content: 'That module setting is not registered. Run /vanta settings to see valid settings.', ephemeral: true });
    const parsed = parseSettingValue(definition, raw);
    if (!parsed.valid) return i.reply({ content: '❌ ' + parsed.error, ephemeral: true });
    if (definition.type === 'channel') {
      const channel = await i.guild.channels.fetch(parsed.value).catch(() => null);
      if (!channel?.isTextBased()) return i.reply({ content: 'Choose a text channel that exists in this server.', ephemeral: true });
      const botMember = i.guild.members.me ?? await i.guild.members.fetchMe().catch(() => null);\n      const channelPermissions = botMember ? channel.permissionsFor(botMember) : null;\n      if (!channelPermissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) return i.reply({ content: 'VANTA needs View Channel and Send Messages in that channel before it can be configured here.', ephemeral: true });
    }
    const current = getGuildSettings(i.guildId);
    if (key === 'leveling.minXp' && parsed.value > current.leveling.maxXp) return i.reply({ content: 'Minimum XP cannot be higher than the current maximum XP.', ephemeral: true });
    if (key === 'leveling.maxXp' && parsed.value < current.leveling.minXp) return i.reply({ content: 'Maximum XP cannot be lower than the current minimum XP.', ephemeral: true });
    const previous = readSettingValue(current, definition);
    await setGuildModuleSetting(i.guildId, moduleId, definition, parsed.value, i.user.id);
    return i.reply({ content: '✅ Updated **' + module.name + ' → ' + key + '** from `' + valueLabel(previous, definition.type) + '` to `' + valueLabel(parsed.value, definition.type) + '`.\nSaved for this server and recorded in VANTA history.', ephemeral: true });
  }

  if (sub === 'history') {
    const history = getModuleSettingHistory(i.guildId, 10);
    const lines = history.map(entry => {
      const oldValue = entry.oldValue === null || entry.oldValue === undefined ? 'Not configured' : String(entry.oldValue);
      const nextValue = entry.newValue === null || entry.newValue === undefined ? 'Not configured' : String(entry.newValue);
      return '**' + entry.moduleId + '.' + entry.key + '** · <@' + entry.actorId + '>\n`' + oldValue + '` → `' + nextValue + '` · <t:' + Math.floor(new Date(entry.createdAt).getTime() / 1000) + ':R>';
    });
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Configuration history').setDescription(lines.join('\n\n') || 'No configuration changes have been recorded yet.')], ephemeral: true });
  }

  if (sub === 'diagnose') {
    let dbOk = false;
    try { dbOk = Boolean(getDatabase().prepare('SELECT 1 AS ok').get()?.ok); } catch {}
    const states = getGuildModuleStates(i.guildId);
    const enabled = listModules().filter(module => module.alwaysEnabled || (states[module.id] ?? module.defaultEnabled)).length;
    const botMember = i.guild.members.me;
    const missing = ['ViewChannel','SendMessages','EmbedLinks'].filter(permission => !botMember?.permissions.has(PermissionFlagsBits[permission]));
    const embed = new EmbedBuilder().setColor(dbOk && !missing.length ? 0x35B56A : 0xE0A23B).setTitle('VANTA • Diagnostics')
      .addFields(
        { name: 'Database', value: dbOk ? 'Connected' : 'Unavailable', inline: true },
        { name: 'Gateway ping', value: Math.round(client.ws.ping) + ' ms', inline: true },
        { name: 'Modules', value: enabled + ' / ' + listModules().length + ' enabled', inline: true },
        { name: 'Bot permissions', value: missing.length ? 'Missing: ' + missing.join(', ') : 'Basic channel permissions available' },
      );
    return i.reply({ embeds: [embed], ephemeral: true });
  }

  if (sub === 'search') {
    const name = i.options.getString('command', true);
    const command = client.commands.get(name);
    if (!command) return i.reply({ content: 'I could not find that command. Try /vanta search and search again.', ephemeral: true });
    return i.reply({ content: '**/' + name + '** — ' + command.data.description + '\nUse /' + name + ' to run it.', ephemeral: true });
  }
}