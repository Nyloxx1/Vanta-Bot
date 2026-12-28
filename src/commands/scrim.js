import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { durationToMs, DURATION_UNIT_CHOICES } from '../lib/time-input.js';
import {
  createScrim, getScrims, getScrim, acceptScrim, cancelScrim,
  reportScrimResult, confirmScrimResult, setScrimMessage,
  getMemberTeam, getTeam,
} from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('scrim')
  .setDescription('Schedule and manage competitive team scrims.')
  .addSubcommand(s => s.setName('create').setDescription('Challenge another team to a scheduled scrim.')
    .addStringOption(o => o.setName('game').setDescription('Game being played').setRequired(true).setMinLength(2).setMaxLength(40))
    .addIntegerOption(o => o.setName('starts_in').setDescription('How long from now the scrim starts (max 180 days)').setRequired(true).setMinValue(1).setMaxValue(259200))
    .addStringOption(o => o.setName('starts_unit').setDescription('Time unit for starts_in').setRequired(true).addChoices(...DURATION_UNIT_CHOICES))
    .addStringOption(o => o.setName('format').setDescription('Match format').setRequired(true).addChoices({ name: 'Best of 1', value: 'BO1' }, { name: 'Best of 3', value: 'BO3' }, { name: 'Best of 5', value: 'BO5' })))
  .addSubcommand(s => s.setName('list').setDescription('List open and scheduled scrims.'))
  .addSubcommand(s => s.setName('view').setDescription('View scrim details.').addStringOption(o => o.setName('id').setDescription('Scrim ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('accept').setDescription('Accept an open scrim as your team.')
    .addStringOption(o => o.setName('id').setDescription('Scrim ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('cancel').setDescription('Cancel your team’s scrim (or staff moderation).')
    .addStringOption(o => o.setName('id').setDescription('Scrim ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('report').setDescription('Report a winner; the opposing captain must confirm.')
    .addStringOption(o => o.setName('id').setDescription('Scrim ID').setRequired(true).setMaxLength(16))
    .addStringOption(o => o.setName('winner_team').setDescription('Winning team ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('confirm').setDescription('Confirm your opponent captain’s result report.')
    .addStringOption(o => o.setName('id').setDescription('Scrim ID').setRequired(true).setMaxLength(16)));

function scrimEmbed(scrim, guild) {
  const host = getTeam(scrim.guildId, scrim.hostTeamId);
  const opponent = scrim.opponentTeamId ? getTeam(scrim.guildId, scrim.opponentTeamId) : null;
  const status = scrim.status === 'open' ? 'Open challenge' : scrim.status.replace('_', ' ');
  return new EmbedBuilder().setColor(0x8B5CF6).setTitle('⚔️ ' + scrim.game + ' scrim')
    .setDescription('**' + (host?.name || 'Former team') + '** vs **' + (opponent?.name || 'Opponent needed') + '**')
    .addFields(
      { name: 'Scrim ID', value: '`' + scrim.id + '`', inline: true },
      { name: 'Format', value: scrim.format, inline: true },
      { name: 'Status', value: status, inline: true },
      { name: 'Starts', value: '<t:' + Math.floor(scrim.startsAt / 1000) + ':F> (<t:' + Math.floor(scrim.startsAt / 1000) + ':R>)' },
    )
    .setFooter({ text: 'Use /scrim accept id:' + scrim.id + ' to challenge with your team.' });
}

export async function execute(i) {
  if (!i.inGuild()) return i.reply({ content: 'Scrims are only available inside a server.', ephemeral: true });
  const action = i.options.getSubcommand();
  const team = getMemberTeam(i.guildId, i.user.id);
  if (action === 'create') {
    if (!team || team.ownerId !== i.user.id) return i.reply({ content: 'You must own a team to create a scrim. Use /teams create first.', ephemeral: true });
    if (!i.channel?.isTextBased()) return i.reply({ content: 'Create a scrim in a text channel.', ephemeral: true });
    const durationMs = durationToMs(i.options.getInteger('starts_in', true), i.options.getString('starts_unit', true), 180);
    const startsAt = durationMs ? Date.now() + durationMs : NaN;
    if (!Number.isSafeInteger(startsAt) || startsAt <= Date.now()) return i.reply({ content: 'Choose a valid start duration between 1 minute and 180 days.', ephemeral: true });
    const created = await createScrim({ guildId: i.guildId, ownerId: i.user.id, teamId: team.id, game: i.options.getString('game', true), startsAt, format: i.options.getString('format', true), channelId: i.channelId });
    if (created.error === 'team-busy') return i.reply({ content: 'Your team already has an open or scheduled scrim.', ephemeral: true });
    if (created.error) return i.reply({ content: 'Only your team owner can create a scrim.', ephemeral: true });
    const posted = await i.channel.send({ embeds: [scrimEmbed(created, i.guild)] }).catch(() => null);
    if (!posted) { await cancelScrim(i.guildId, created.id, i.user.id); return i.reply({ content: 'VANTA could not publish the scrim. Check channel permissions.', ephemeral: true }); }
    await setScrimMessage(i.guildId, created.id, posted.id);
    return i.reply({ content: '⚔️ Scrim challenge **' + created.id + '** posted. Other team captains can accept it with /scrim accept.', ephemeral: true });
  }
  if (action === 'list') {
    const rows = getScrims(i.guildId).filter(item => ['open', 'scheduled'].includes(item.status));
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x8B5CF6).setTitle('⚔️ Team scrims').setDescription(rows.length ? rows.slice(0, 15).map(item => '**' + item.id + '** · ' + item.game + ' · ' + item.format + ' · <t:' + Math.floor(item.startsAt / 1000) + ':R> · ' + (item.opponentTeamId ? 'Scheduled' : 'Open')).join('\n') : 'No open or scheduled scrims.')], ephemeral: true });
  }
  const id = i.options.getString('id', true);
  const scrim = getScrim(i.guildId, id);
  if (!scrim) return i.reply({ content: 'Scrim not found in this server.', ephemeral: true });
  if (action === 'view') return i.reply({ embeds: [scrimEmbed(scrim, i.guild)], ephemeral: true });
  if (action === 'accept') {
    if (!team || team.ownerId !== i.user.id) return i.reply({ content: 'You must own a team to accept a scrim.', ephemeral: true });
    const result = await acceptScrim(i.guildId, id, team.id, i.user.id);
    if (result.error) return i.reply({ content: ({ 'not-open': 'That scrim is no longer open.', 'team-owner-required': 'You must own an active team.', 'same-team': 'Your team cannot challenge itself.', 'team-busy': 'Your team already has an open or scheduled scrim.' })[result.error] || 'That scrim could not be accepted.', ephemeral: true });
    const channel = await i.guild.channels.fetch(scrim.channelId).catch(() => null);
    const message = channel?.isTextBased() ? await channel.messages.fetch(scrim.messageId).catch(() => null) : null;
    if (message) await message.edit({ embeds: [scrimEmbed(result.scrim, i.guild)] }).catch(() => null);
    return i.reply({ content: '✅ Your team accepted **' + id + '**. Confirm match results with the opposing captain after the scrim.', ephemeral: true });
  }
  if (action === 'cancel') {
    const result = await cancelScrim(i.guildId, id, i.user.id, i.memberPermissions?.has(PermissionFlagsBits.ManageGuild) || i.memberPermissions?.has(PermissionFlagsBits.ManageMessages));
    if (result.error) return i.reply({ content: result.error === 'not-owner' ? 'Only the host captain or staff can cancel this scrim.' : 'This scrim cannot be cancelled.', ephemeral: true });
    return i.reply({ content: 'Scrim **' + id + '** was cancelled.', ephemeral: true });
  }
  if (action === 'report') {
    const winner = i.options.getString('winner_team', true);
    const result = await reportScrimResult(i.guildId, id, i.user.id, winner);
    if (result.error) return i.reply({ content: ({ 'not-scheduled': 'This scrim is not scheduled.', 'not-authorised': 'Only a team captain in this scrim can report a winner.', 'pending-confirmation': 'A result is already waiting for confirmation.' })[result.error] || 'Scrim not found.', ephemeral: true });
    return i.reply({ content: 'Result submitted. The opposing team captain must run /scrim confirm id:' + id + '.', ephemeral: true });
  }
  const result = await confirmScrimResult(i.guildId, id, i.user.id);
  if (result.error) return i.reply({ content: ({ 'no-pending-result': 'There is no result waiting for confirmation.', 'not-opponent-captain': 'Only the opposing team captain can confirm this result.' })[result.error] || 'Scrim not found.', ephemeral: true });
  return i.reply({ content: '🏆 Result confirmed. Winning team: **' + result.scrim.winnerTeamId + '**. Scrim **' + id + '** is complete.', ephemeral: true });
}
