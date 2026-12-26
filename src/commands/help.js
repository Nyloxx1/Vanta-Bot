import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const GROUPS = {
  'Getting started': ['help','vanta','ping','botinfo','serverinfo','userinfo','avatar'],
  Moderation: ['warn','warnings','clearwarnings','timeout','untimeout','kick','ban','purge','modlogs'],
  'Server management': ['configure','automod','filterword','setlogs','setwelcome','setsuggestions','setbirthdays','autorole','slowmode','lock','unlock'],
  Community: ['announce','poll','suggest','giveaway','birthday','remind','ticket','ticket-close'],
  Economy: ['balance','daily','work','pay','shop','buy','inventory','pet','leaderboard','rank'],
  Fun: ['coinflip','dice','choose','rps','say'],
};

export const data = new SlashCommandBuilder()
  .setName('help')
  .setDescription('Browse VANTA commands by category.')
  .addStringOption(option => option.setName('category').setDescription('Show one command category').setRequired(false)
    .addChoices(...Object.keys(GROUPS).map(name => ({ name, value: name }))));

export async function execute(interaction, client) {
  const selected = interaction.options.getString('category');
  const groups = selected ? [[selected, GROUPS[selected]]] : Object.entries(GROUPS);
  const embeds = groups.map(([name, commandNames]) => {
    const commands = commandNames
      .map(commandName => client.commands.get(commandName))
      .filter(Boolean)
      .map(command => `**/${command.data.name}** — ${command.data.description}`);
    return new EmbedBuilder()
      .setColor(0x9B6DFF)
      .setTitle(`VANTA • ${name}`)
      .setDescription(commands.join('\n') || 'No commands are currently available in this category.');
  });
  if (!selected) embeds[0].setFooter({ text: `${client.commands.size} commands loaded • Use /vanta to search by name` });
  await interaction.reply({ embeds, ephemeral: true });
}
