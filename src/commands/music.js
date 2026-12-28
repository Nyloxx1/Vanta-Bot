import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { clearMusicQueue, enqueueTrack, formatDuration, getMusicSession, getAudiusTrack, leaveMusicVoice, pauseTrack, resolveAudiusTrack, resumeTrack, searchAudiusTracks, setMusicRepeat, shuffleMusicQueue, skipTrack } from '../lib/music-player.js';

export const data = new SlashCommandBuilder()
  .setName('music').setDescription('Play music in your voice channel using the Audius music catalogue.')
  .addSubcommand(s => s.setName('play').setDescription('Play or queue an Audius track.').addStringOption(o => o.setName('query').setDescription('Track name, artist, Audius URL or autocomplete result').setRequired(true).setMaxLength(200).setAutocomplete(true)))
  .addSubcommand(s => s.setName('search').setDescription('Search the Audius music catalogue.').addStringOption(o => o.setName('query').setDescription('Track or artist name').setRequired(true).setMaxLength(120)))
  .addSubcommand(s => s.setName('queue').setDescription('Show the current track and upcoming queue.'))
  .addSubcommand(s => s.setName('nowplaying').setDescription('Show the currently playing track.'))
  .addSubcommand(s => s.setName('skip').setDescription('Skip the current track.'))
  .addSubcommand(s => s.setName('pause').setDescription('Pause playback.'))
  .addSubcommand(s => s.setName('resume').setDescription('Resume playback.'))
  .addSubcommand(s => s.setName('stop').setDescription('Stop playback and clear the queue.'))
  .addSubcommand(s => s.setName('shuffle').setDescription('Shuffle the upcoming queue.'))
  .addSubcommand(s => s.setName('repeat').setDescription('Set the repeat mode.').addStringOption(o => o.setName('mode').setDescription('Repeat mode').setRequired(true).addChoices({ name: 'Off', value: 'off' }, { name: 'Current track', value: 'track' }, { name: 'Queue', value: 'queue' })))
  .addSubcommand(s => s.setName('leave').setDescription('Stop playback and leave the voice channel.'))
  .addSubcommand(s => s.setName('terms').setDescription('View Audius content and privacy terms.'));

function trackLine(track, index) { return '**' + (index + 1) + '.** ' + track.title + ' — ' + track.artist + ' (' + formatDuration(track.duration) + ')'; }

export async function autocomplete(interaction) {
  const focused = interaction.options.getFocused();
  if (focused.trim().length < 2) return interaction.respond([]);
  try {
    const tracks = await searchAudiusTracks(focused, 8);
    return interaction.respond(tracks.slice(0, 8).map(track => ({ name: (track.title + ' — ' + track.artist).slice(0, 100), value: 'audius:' + track.id })));
  } catch { return interaction.respond([]); }
}

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Music commands only work inside a server.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  if (sub === 'terms') return interaction.reply({ content: 'VANTA Music uses the Audius API and catalogue. By using it, please review the [Audius Terms of Use](https://audius.co/documents/TermsOfUse.pdf), [Audius API Terms](https://redirect.audius.co/documents/ApiTerms.pdf) and [Audius Privacy Policy](https://audius.co/legal/privacy-policy).', ephemeral: true });
  if (sub === 'play') {
    await interaction.deferReply();
    try {
      const query = interaction.options.getString('query').trim();
      let track;
      if (query.startsWith('audius:')) track = await getAudiusTrack(query.slice(7));
      else if (/^https?:\/\//i.test(query)) track = await resolveAudiusTrack(query);
      else track = (await searchAudiusTracks(query, 1))[0];
      if (!track) return interaction.editReply({ content: 'I could not find a streamable track for that search. Try /music search.' });
      const { position } = await enqueueTrack(interaction, track);
      return interaction.editReply({ content: position === 1 ? '🎵 Starting **' + track.title + '** by **' + track.artist + '**.' : '➕ Added **' + track.title + '** by **' + track.artist + '** to the queue at position **' + position + '**.' });
    } catch (error) { return interaction.editReply({ content: '❌ ' + error.message }); }
  }
  if (sub === 'search') {
    await interaction.deferReply({ ephemeral: true });
    try {
      const tracks = await searchAudiusTracks(interaction.options.getString('query'), 8);
      if (!tracks.length) return interaction.editReply({ content: 'No streamable tracks found. Try another search.' });
      const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('🎵 Audius search results')
        .setDescription(tracks.map((track, index) => trackLine(track, index)).join('\n\n'))
        .setFooter({ text: 'Use /music play autocomplete to choose a result.' });
      return interaction.editReply({ embeds: [embed] });
    } catch (error) { return interaction.editReply({ content: '❌ ' + error.message }); }
  }
  const session = getMusicSession(interaction.guildId);
  const playbackControls = new Set(['skip', 'pause', 'resume', 'stop', 'shuffle', 'repeat', 'leave']);
  if (session && playbackControls.has(sub)) {
    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    const activeVoiceChannelId = session.connection?.joinConfig?.channelId;
    if (!member?.voice?.channel || member.voice.channel.id !== activeVoiceChannelId) {
      return interaction.reply({ content: 'Join VANTA Music in the same voice channel to control its playback.', ephemeral: true });
    }
  }
  if (sub === 'queue') {
    if (!session?.current && !session?.queue.length) return interaction.reply({ content: 'The music queue is empty.', ephemeral: true });
    const upcoming = session.queue.slice(0, 10);
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('🎶 VANTA Music queue')
      .setDescription((session.current ? '**Now playing**\n' + trackLine(session.current, 0) : 'Nothing is playing.') + (upcoming.length ? '\n\n**Up next**\n' + upcoming.map((track, index) => trackLine(track, index)).join('\n') : '\n\nNo upcoming tracks.'))
      .addFields({ name: 'Upcoming tracks', value: String(session.queue.length), inline: true }, { name: 'Repeat', value: session.repeat, inline: true });
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }
  if (sub === 'nowplaying') {
    if (!session?.current) return interaction.reply({ content: 'Nothing is currently playing.', ephemeral: true });
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('🎵 Now playing').setDescription('**' + session.current.title + '**\n' + session.current.artist).addFields({ name: 'Duration', value: formatDuration(session.current.duration), inline: true }, { name: 'Repeat', value: session.repeat, inline: true });
    if (session.current.permalink) embed.setURL(session.current.permalink);
    return interaction.reply({ embeds: [embed] });
  }
  if (sub === 'skip') return interaction.reply({ content: skipTrack(interaction.guildId) ? '⏭️ Skipped the current track.' : 'There is no track playing to skip.', ephemeral: true });
  if (sub === 'pause') return interaction.reply({ content: pauseTrack(interaction.guildId) ? '⏸️ Playback paused.' : 'Playback is not currently playing.', ephemeral: true });
  if (sub === 'resume') return interaction.reply({ content: resumeTrack(interaction.guildId) ? '▶️ Playback resumed.' : 'Playback is not paused.', ephemeral: true });
  if (sub === 'stop') return interaction.reply({ content: clearMusicQueue(interaction.guildId) ? '⏹️ Playback stopped and the queue was cleared.' : 'There is no active music session.', ephemeral: true });
  if (sub === 'shuffle') {
    const count = shuffleMusicQueue(interaction.guildId);
    return interaction.reply({ content: count ? '🔀 Shuffled ' + count + ' upcoming track(s).' : 'There are no upcoming tracks to shuffle.', ephemeral: true });
  }
  if (sub === 'repeat') {
    const mode = interaction.options.getString('mode');
    return interaction.reply({ content: setMusicRepeat(interaction.guildId, mode) ? '🔁 Repeat mode set to **' + mode + '**.' : 'Start a music session before setting repeat.', ephemeral: true });
  }
  if (sub === 'leave') return interaction.reply({ content: leaveMusicVoice(interaction.guildId) ? '👋 Stopped music and left the voice channel.' : 'VANTA is not connected to a music voice session.', ephemeral: true });
  return interaction.reply({ content: 'Unknown music action.', ephemeral: true });
}
