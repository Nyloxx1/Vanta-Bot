import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import {
  createTournament, getTournaments, getTournament, joinTournament, leaveTournament,
  reportTournamentResult, confirmTournamentResult, cancelTournament,
} from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('tournament')
  .setDescription('Run server gaming tournaments with verified match results.')
  .addSubcommand(s => s.setName('create').setDescription('Open tournament registration.')
    .addStringOption(o => o.setName('name').setDescription('Tournament name').setRequired(true).setMinLength(3).setMaxLength(60))
    .addStringOption(o => o.setName('game').setDescription('Game being played').setRequired(true).setMinLength(2).setMaxLength(40))
    .addIntegerOption(o => o.setName('size').setDescription('Number of players').setRequired(true).addChoices({ name: '4 players', value: 4 }, { name: '8 players', value: 8 }, { name: '16 players', value: 16 })))
  .addSubcommand(s => s.setName('list').setDescription('Browse open and active tournaments.'))
  .addSubcommand(s => s.setName('join').setDescription('Register for a tournament.')
    .addStringOption(o => o.setName('id').setDescription('Tournament ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('leave').setDescription('Withdraw before the bracket starts.')
    .addStringOption(o => o.setName('id').setDescription('Tournament ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('bracket').setDescription('View registration or the current bracket.')
    .addStringOption(o => o.setName('id').setDescription('Tournament ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('report').setDescription('Report a match winner; the opponent must confirm.')
    .addStringOption(o => o.setName('id').setDescription('Tournament ID').setRequired(true).setMaxLength(16))
    .addStringOption(o => o.setName('match').setDescription('Match ID, e.g. R1-M1').setRequired(true).setMaxLength(12))
    .addUserOption(o => o.setName('winner').setDescription('Player who won').setRequired(true)))
  .addSubcommand(s => s.setName('confirm').setDescription('Confirm your opponent’s reported result.')
    .addStringOption(o => o.setName('id').setDescription('Tournament ID').setRequired(true).setMaxLength(16))
    .addStringOption(o => o.setName('match').setDescription('Match ID').setRequired(true).setMaxLength(12)))
  .addSubcommand(s => s.setName('cancel').setDescription('Cancel a tournament you own (or moderate).')
    .addStringOption(o => o.setName('id').setDescription('Tournament ID').setRequired(true).setMaxLength(16)));

function tournamentSummary(item) {
  const status = item.status === 'registration' ? 'Registration open' : item.status === 'in_progress' ? 'In progress' : item.status === 'completed' ? 'Completed' : 'Cancelled';
  return '**' + item.name + '** — ' + item.game + '\\nID: `' + item.id + '` · ' + item.participants.length + '/' + item.size + ' players · ' + status;
}

function bracketEmbed(item) {
  if (item.status === 'registration') {
    return new EmbedBuilder().setColor(0x8b5cf6).setTitle('🏆 ' + item.name + ' — Registration')
      .setDescription(item.participants.length ? item.participants.map((id, i) => (i + 1) + '. <@' + id + '>').join('\\n') : 'No players registered yet.')
      .setFooter({ text: item.participants.length + '/' + item.size + ' players • ' + item.game + ' • ID ' + item.id });
  }
  const rounds = [...new Set(item.matches.map(match => match.round))].sort((a, b) => a - b);
  const fields = rounds.map(round => {
    const matches = item.matches.filter(match => match.round === round);
    const lines = matches.map(match => {
      const left = match.player1 ? '<@' + match.player1 + '>' : 'TBD';
      const right = match.player2 ? '<@' + match.player2 + '>' : 'TBD';
      const result = match.winnerId ? '🏅 Winner: <@' + match.winnerId + '>' : match.pendingResult ? '⏳ Awaiting opponent confirmation' : '⌛ Awaiting result';
      return '**' + match.id + '**\\n' + left + ' vs ' + right + '\\n' + result;
    });
    return { name: 'Round ' + round, value: lines.join('\\n\\n') || 'No matches.', inline: false };
  });
  const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle('🏆 ' + item.name + ' bracket')
    .setDescription(item.game + ' · ' + item.status.replace('_', ' ')).addFields(fields);
  if (item.winnerId) embed.setFooter({ text: 'Tournament champion: ' + item.winnerId });
  return embed;
}

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Tournaments are only available inside servers.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  if (sub === 'create') {
    const item = await createTournament({ guildId: interaction.guildId, ownerId: interaction.user.id, name: interaction.options.getString('name'), game: interaction.options.getString('game'), size: interaction.options.getInteger('size') });
    return interaction.reply({ content: '✅ Tournament created. Share ID `' + item.id + '` so players can register with /tournament join.', embeds: [bracketEmbed(item)], ephemeral: true });
  }
  if (sub === 'list') {
    const items = getTournaments(interaction.guildId);
    if (!items.length) return interaction.reply({ content: 'No open or active tournaments right now.', ephemeral: true });
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('🏆 Server tournaments').setDescription(items.slice(0, 10).map(tournamentSummary).join('\\n\\n'))], ephemeral: true, allowedMentions: { parse: [] } });
  }
  const id = interaction.options.getString('id').trim().toUpperCase();
  const item = getTournament(interaction.guildId, id);
  if (!item) return interaction.reply({ content: 'Tournament not found in this server.', ephemeral: true });
  if (sub === 'bracket') return interaction.reply({ embeds: [bracketEmbed(item)], ephemeral: true, allowedMentions: { parse: [] } });
  if (sub === 'join') {
    const result = await joinTournament(interaction.guildId, id, interaction.user.id);
    const messages = { 'not-found': 'Tournament not found.', 'registration-closed': 'Registration has closed; the bracket is already underway.', 'already-joined': 'You are already registered.', full: 'The tournament is full.' };
    if (result.error) return interaction.reply({ content: messages[result.error] || 'Could not join tournament.', ephemeral: true });
    return interaction.reply({ content: result.tournament.status === 'in_progress' ? '🎮 The bracket is full and the tournament has started!' : '✅ Registered! ' + result.tournament.participants.length + '/' + result.tournament.size + ' players.', ephemeral: true });
  }
  if (sub === 'leave') {
    const result = await leaveTournament(interaction.guildId, id, interaction.user.id);
    const messages = { 'registration-closed': 'You cannot leave after the bracket starts.', 'not-joined': 'You are not registered.' };
    if (result.error) return interaction.reply({ content: messages[result.error] || 'Could not withdraw.', ephemeral: true });
    return interaction.reply({ content: 'You have withdrawn from **' + item.name + '**.', ephemeral: true });
  }
  if (sub === 'report') {
    const winner = interaction.options.getUser('winner');
    if (winner.bot) return interaction.reply({ content: 'A bot cannot be a tournament winner.', ephemeral: true });
    const result = await reportTournamentResult(interaction.guildId, id, interaction.options.getString('match'), interaction.user.id, winner.id);
    const messages = { 'not-active': 'This tournament is not in progress.', 'invalid-match': 'You must be one of the two players in that match, and the winner must be one of them.', 'already-decided': 'That match already has a confirmed winner.', 'pending-confirmation': 'A result is already waiting for the opponent to confirm.' };
    if (result.error) return interaction.reply({ content: messages[result.error] || 'Could not report that result.', ephemeral: true });
    const opponent = [result.match.player1, result.match.player2].find(userId => userId !== interaction.user.id);
    return interaction.reply({ content: '📝 Result submitted. <@' + opponent + '> must run /tournament confirm with tournament ID `' + id + '` and match `' + result.match.id + '`.', ephemeral: true, allowedMentions: { users: [opponent] } });
  }
  if (sub === 'confirm') {
    const result = await confirmTournamentResult(interaction.guildId, id, interaction.options.getString('match'), interaction.user.id);
    const messages = { 'no-pending-result': 'There is no pending result for that match.', 'not-opponent': 'Only the other player in that match can confirm the result.' };
    if (result.error) return interaction.reply({ content: messages[result.error] || 'Could not confirm the result.', ephemeral: true });
    return interaction.reply({ content: result.tournament.status === 'completed' ? '🏆 Tournament complete! Champion: <@' + result.winnerId + '>.' : '✅ Result confirmed. The winner advances to the next round.', ephemeral: true, allowedMentions: { parse: [] } });
  }
  const canModerate = interaction.memberPermissions?.has('ManageGuild') || interaction.guild.ownerId === interaction.user.id;
  const result = await cancelTournament(interaction.guildId, id, interaction.user.id, Boolean(canModerate));
  if (result.error === 'not-owner') return interaction.reply({ content: 'Only the tournament host or a server manager can cancel it.', ephemeral: true });
  if (result.error) return interaction.reply({ content: 'That tournament is already finished.', ephemeral: true });
  return interaction.reply({ content: 'Tournament **' + item.name + '** has been cancelled.', ephemeral: true });
}
