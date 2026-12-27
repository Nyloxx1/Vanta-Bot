import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { listModules, getModule } from '../core/module-registry/registry.js';
import { getGuildModuleStates, setGuildModuleEnabled } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('modules')
  .setDescription('View and configure VANTA modules for this server.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(sub => sub.setName('list').setDescription('Show available modules and their status.'))
  .addSubcommand(sub => sub.setName('enable').setDescription('Enable a module for this server.')
    .addStringOption(option => option.setName('module').setDescription('Module to enable').setRequired(true).setAutocomplete(true)))
  .addSubcommand(sub => sub.setName('disable').setDescription('Disable a module for this server.')
    .addStringOption(option => option.setName('module').setDescription('Module to disable').setRequired(true).setAutocomplete(true)));

function canManage(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) || interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
}

export async function autocomplete(interaction) {
  const focused = interaction.options.getFocused().toLowerCase();
  const modules = listModules().filter(module => !module.alwaysEnabled);
  await interaction.respond(modules
    .filter(module => module.id.includes(focused) || module.name.toLowerCase().includes(focused))
    .slice(0, 25)
    .map(module => ({ name: module.name, value: module.id })));
}

export async function execute(interaction) {
  if (!interaction.inGuild()) return interaction.reply({ content: 'This command can only be used inside a server.', ephemeral: true });
  if (!canManage(interaction)) return interaction.reply({ content: 'You need **Manage Server** permission to configure VANTA modules.', ephemeral: true });

  const action = interaction.options.getSubcommand();
  if (action === 'list') {
    const states = getGuildModuleStates(interaction.guildId);
    const lines = listModules().map(module => {
      const enabled = module.alwaysEnabled || (states[module.id] ?? module.defaultEnabled);
      return (enabled ? '🟢' : '⚫') + ' **' + module.name + '** — ' + module.description;
    });
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Server modules').setDescription(lines.join('\n')).setFooter({ text: 'Use /modules enable or /modules disable to configure modules.' });
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }

  const moduleId = interaction.options.getString('module', true);
  const module = getModule(moduleId);
  if (!module) return interaction.reply({ content: 'That module does not exist. Run /modules list to see available modules.', ephemeral: true });
  if (module.alwaysEnabled) return interaction.reply({ content: 'The Core module is always enabled because it contains essential VANTA commands.', ephemeral: true });

  const enabled = action === 'enable';
  await setGuildModuleEnabled(interaction.guildId, module.id, enabled);
  return interaction.reply({ content: (enabled ? '✅ Enabled' : '⏸️ Disabled') + ' **' + module.name + '** for this server. Its saved data has been preserved.', ephemeral: true });
}
