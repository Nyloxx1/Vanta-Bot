import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

// Keep command names unchanged; this controls only the order and categories shown in /help.
const GROUPS = {
  'Getting started': ['help', 'vanta', 'modules', 'ping', 'botinfo'],
  'Server management': [
    'configure', 'snapshot', 'channels', 'autorole', 'selfroles', 'tempvoice',
    'setlogs', 'setwelcome', 'setsuggestions', 'setbirthdays',
    'lock', 'unlock', 'slowmode', 'serverinfo', 'serverhealth',
  ],
  Moderation: ['warn', 'warnings', 'clearwarnings', 'timeout', 'untimeout', 'kick', 'ban', 'purge', 'modlogs', 'appeal'],
  Security: ['automod', 'filterword', 'raidprotection'],
  Community: ['announce', 'poll', 'suggest', 'giveaway', 'birthday', 'remind', 'ticket', 'ticket-close'],
  Gaming: ['lfg'],
  Progression: ['rank', 'levelconfig', 'leaderboard'],
  Economy: ['balance', 'daily', 'work', 'pay', 'shop', 'buy', 'inventory', 'pet'],
  Fun: ['coinflip', 'dice', 'choose', 'rps', 'say', 'avatar', 'userinfo', 'embedbuilder'],
};

export const data = new SlashCommandBuilder()
  .setName('help')
  .setDescription('Browse VANTA commands using interactive category buttons.');

function categoryEmbed(name, client) {
  const commands = GROUPS[name]
    .map(commandName => client.commands.get(commandName))
    .filter(Boolean)
    .map(command => '**/' + command.data.name + '** — ' + command.data.description);
  return new EmbedBuilder()
    .setColor(0x9B6DFF)
    .setTitle('VANTA • ' + name)
    .setDescription(commands.join('\n') || 'No commands are currently available in this category.')
    .setFooter({ text: client.commands.size + ' commands loaded • Select another category below' });
}

function categoryRows(active, client) {
  const names = Object.keys(GROUPS);
  return [names.slice(0, 5), names.slice(5)].filter(row => row.length).map(namesInRow =>
    new ActionRowBuilder().addComponents(namesInRow.map(name =>
      new ButtonBuilder()
        .setCustomId('vanta:help:category:' + name)
        .setLabel(name)
        .setStyle(name === active ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(name === active)
    ))
  );
}

export async function execute(interaction, client) {
  const first = Object.keys(GROUPS)[0];
  await interaction.reply({
    content: 'Choose a category to browse VANTA commands. This menu is only visible to you.',
    embeds: [categoryEmbed(first, client)],
    components: categoryRows(first, client),
    ephemeral: true,
  });
}

export async function handleComponent(interaction, client) {
  const selected = interaction.customId.split(':').slice(3).join(':');
  if (!Object.hasOwn(GROUPS, selected)) return interaction.reply({ content: 'That help category is no longer available. Run /help again.', ephemeral: true });
  await interaction.update({
    content: 'Choose a category to browse VANTA commands. This menu is only visible to you.',
    embeds: [categoryEmbed(selected, client)],
    components: categoryRows(selected, client),
  });
}
