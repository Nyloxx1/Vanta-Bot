import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import { AudioPlayerStatus, NoSubscriberBehavior, StreamType, VoiceConnectionStatus, createAudioPlayer, createAudioResource, entersState, joinVoiceChannel } from '@discordjs/voice';
import ffmpegStatic from 'ffmpeg-static';

const API_BASE = 'https://api.audius.co/v1/';
const sessions = new Map();
const ffmpegBinary = process.env.FFMPEG_PATH || ffmpegStatic;

function apiHeaders() { return process.env.AUDIOUS_API_KEY ? { 'x-api-key': process.env.AUDIOUS_API_KEY } : {}; }

async function requestAudius(path) {
  const requestUrl = new URL(path.startsWith('/') ? path.slice(1) : path, API_BASE);
  const response = await fetch(requestUrl, { headers: apiHeaders(), signal: AbortSignal.timeout(12_000), redirect: 'follow' });
  if (!response.ok) {
    if (response.status === 404) throw new Error('That Audius track or link could not be found.');
    if (response.status === 429) throw new Error('Audius is rate-limiting requests. Please try again shortly.');
    throw new Error('Audius request failed (HTTP ' + response.status + ').');
  }
  const payload = await response.json();
  if (!payload || payload.data == null) throw new Error('Audius returned an unexpected response.');
  return payload.data;
}

function normalizeTrack(track) {
  if (!track || typeof track.id !== 'string' || !track.title || !track.user?.name || track.is_streamable === false) return null;
  return { id: track.id, title: String(track.title).slice(0, 180), artist: String(track.user.name).slice(0, 100), duration: Number.isFinite(track.duration) ? Math.max(0, Math.floor(track.duration)) : 0, permalink: typeof track.permalink === 'string' ? track.permalink : null, artwork: track.artwork?.['150x150'] || track.artwork?.['480x480'] || null };
}

export function buildFfmpegArgs() {
  return [
    '-hide_banner', '-loglevel', 'error',
    '-i', 'pipe:0',
    '-map', '0:a:0', '-vn', '-sn', '-dn',
    '-ac', '2', '-ar', '48000',
    '-c:a', 'libopus', '-application', 'audio',
    '-compression_level', '10', '-vbr', 'on',
    '-b:a', '160k', '-frame_duration', '20',
    '-f', 'ogg', 'pipe:1',
  ];
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '?:??';
  const value = Math.floor(seconds), hours = Math.floor(value / 3600), minutes = Math.floor((value % 3600) / 60), remainder = value % 60;
  return hours ? hours + ':' + String(minutes).padStart(2, '0') + ':' + String(remainder).padStart(2, '0') : minutes + ':' + String(remainder).padStart(2, '0');
}

export function shuffleItems(items, random = Math.random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

export async function searchAudiusTracks(query, limit = 5) {
  const clean = String(query || '').trim().slice(0, 120);
  if (clean.length < 2) return [];
  const data = await requestAudius('/tracks/search?query=' + encodeURIComponent(clean) + '&limit=' + Math.min(10, Math.max(1, limit)));
  return (Array.isArray(data) ? data : []).map(normalizeTrack).filter(Boolean);
}

export async function getAudiusTrack(id) {
  const data = await requestAudius('/tracks/' + encodeURIComponent(id));
  const track = normalizeTrack(data);
  if (!track) throw new Error('This track is unavailable for streaming through Audius.');
  return track;
}

export async function resolveAudiusTrack(url) {
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('Enter a valid Audius track link or a search phrase.'); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || !['audius.co', 'www.audius.co'].includes(parsed.hostname.toLowerCase())) throw new Error('Only secure Audius track links are supported. You can also search by track or artist name.');
  const data = await requestAudius('/resolve?url=' + encodeURIComponent(parsed.toString()));
  if (Array.isArray(data)) throw new Error('That Audius link does not point to a single track.');
  const track = normalizeTrack(data);
  if (!track) throw new Error('That Audius link is not a streamable track. Try searching for another track.');
  return track;
}

function getOrCreateSession(guildId) {
  let session = sessions.get(guildId);
  if (session) return session;
  const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
  session = { player, connection: null, queue: [], current: null, repeat: 'off', ffmpeg: null, streamAbortController: null, textChannel: null, starting: false };
  player.on(AudioPlayerStatus.Idle, () => {
    const finished = session.current;
    session.current = null;
    if (finished && session.repeat === 'track') session.queue.unshift(finished);
    else if (finished && session.repeat === 'queue') session.queue.push(finished);
    session.ffmpeg = null;
    session.streamAbortController = null;
    void playNext(guildId, session).catch(error => session.textChannel?.send({ content: '⚠️ VANTA Music could not start the next track: ' + error.message }).catch(() => {}));
  });
  player.on('error', error => {
    session.textChannel?.send({ content: '⚠️ A music playback error occurred. Skipping to the next track.' }).catch(() => {});
    session.streamAbortController?.abort();
    session.streamAbortController = null;
    session.ffmpeg?.kill('SIGKILL');
    session.ffmpeg = null;
    if (session.player.state.status !== AudioPlayerStatus.Idle) session.player.stop(true);
  });
  sessions.set(guildId, session);
  return session;
}

async function ensureVoiceSession(interaction) {
  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  const voiceChannel = member?.voice?.channel;
  if (!voiceChannel) throw new Error('Join a voice channel before using music commands.');
  const botMember = interaction.guild.members.me ?? await interaction.guild.members.fetchMe().catch(() => null);
  const permissions = botMember ? voiceChannel.permissionsFor(botMember) : null;
  if (!permissions?.has(['Connect', 'Speak'])) throw new Error('I need Connect and Speak permissions in your voice channel.');
  const session = getOrCreateSession(interaction.guildId);
  if ((session.current || session.starting) && session.connection?.joinConfig?.channelId && session.connection.joinConfig.channelId !== voiceChannel.id) {
    throw new Error('VANTA Music is already active in another voice channel. Join that channel first.');
  }
  const connection = joinVoiceChannel({ channelId: voiceChannel.id, guildId: interaction.guildId, adapterCreator: interaction.guild.voiceAdapterCreator, selfDeaf: true });
  session.connection = connection;
  connection.subscribe(session.player);
  try { await entersState(connection, VoiceConnectionStatus.Ready, 20_000); }
  catch {
    connection.destroy();
    session.connection = null;
    throw new Error('I could not connect to your voice channel. Check my Connect and Speak permissions.');
  }
  return session;
}

async function playNext(guildId, session) {
  if (session.starting || session.current || !session.queue.length) return;
  if (!session.connection || session.connection.state.status !== VoiceConnectionStatus.Ready) return;
  if (!ffmpegBinary) throw new Error('FFmpeg is unavailable. Set FFMPEG_PATH or install the bundled ffmpeg-static package.');
  const track = session.queue.shift();
  session.starting = true;
  try {
    const controller = new AbortController();
    session.streamAbortController = controller;
    const connectTimeout = setTimeout(() => controller.abort(new Error('Audius stream connection timed out.')), 20_000);
    let response;
    try {
      const endpoint = new URL('tracks/' + encodeURIComponent(track.id) + '/stream?app_name=VANTA', API_BASE);
      response = await fetch(endpoint, { headers: apiHeaders(), redirect: 'manual', signal: controller.signal });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) throw new Error('Audius returned a redirect without a stream location.');
        const streamUrl = new URL(location, endpoint);
        if (streamUrl.protocol !== 'https:' || streamUrl.username || streamUrl.password) throw new Error('Audius returned an unsafe stream destination.');
        await response.body?.cancel().catch(() => {});
        response = await fetch(streamUrl, { redirect: 'follow', signal: controller.signal });
      }
    } finally {
      clearTimeout(connectTimeout);
    }
    if (!response.ok || !response.body) throw new Error('Audius could not provide a stream for this track (HTTP ' + response.status + ').');
    const ffmpeg = spawn(ffmpegBinary, buildFfmpegArgs(), { stdio: ['pipe', 'pipe', 'pipe'] });
    session.ffmpeg = ffmpeg;
    let ffmpegError = '';
    ffmpeg.stderr.setEncoding('utf8');
    ffmpeg.stderr.on('data', chunk => { ffmpegError = (ffmpegError + chunk).slice(-1500); });
    ffmpeg.once('error', error => {
      session.textChannel?.send({ content: '⚠️ FFmpeg could not start: ' + error.message }).catch(() => {});
      session.current = null;
      if (session.player.state.status !== AudioPlayerStatus.Idle) session.player.stop(true);
    });
    const audioInput = Readable.fromWeb(response.body);
    audioInput.on('error', () => ffmpeg.kill('SIGKILL'));
    ffmpeg.stdin.on('error', () => {});
    audioInput.pipe(ffmpeg.stdin);
    const resource = createAudioResource(ffmpeg.stdout, { inputType: StreamType.OggOpus });
    session.current = track;
    session.player.play(resource);
    session.textChannel?.send({ content: '🎵 Now playing: ' + track.title + ' — ' + track.artist + ' (' + formatDuration(track.duration) + ')', allowedMentions: { parse: [] } }).catch(() => {});
    ffmpeg.once('close', code => {
      if (code && session.current?.id === track.id && session.player.state.status !== AudioPlayerStatus.Idle) {
        session.textChannel?.send({ content: '⚠️ This track could not be decoded. ' + (ffmpegError ? 'FFmpeg: ' + ffmpegError.slice(0, 500) : '') }).catch(() => {});
        session.current = null;
        session.player.stop(true);
      }
    });
  } catch (error) {
    session.current = null;
    throw error;
  } finally {
    if (session.streamAbortController?.signal.aborted) session.streamAbortController = null;
    session.starting = false;
    if (!session.current && session.queue.length) queueMicrotask(() => void playNext(guildId, session).catch(error => session.textChannel?.send({ content: '⚠️ Playback failed: ' + error.message }).catch(() => {})));
  }
}

export async function enqueueTrack(interaction, track) {
  const session = await ensureVoiceSession(interaction);
  session.textChannel = interaction.channel;
  if (session.queue.length >= 50) throw new Error('The music queue is full (50 upcoming tracks).');
  session.queue.push(track);
  const position = session.queue.length + (session.current || session.starting ? 1 : 0);
  if (!session.current) await playNext(interaction.guildId, session);
  return { position, session };
}
export function getMusicSession(guildId) { return sessions.get(guildId) ?? null; }
export function skipTrack(guildId) {
  const session = sessions.get(guildId);
  if (!session || (!session.current && !session.starting)) return false;
  session.streamAbortController?.abort(); session.streamAbortController = null;
  session.ffmpeg?.kill('SIGKILL'); session.ffmpeg = null; session.current = null; session.player.stop(true);
  return true;
}
export function pauseTrack(guildId) { return sessions.get(guildId)?.player.pause() ?? false; }
export function resumeTrack(guildId) { return sessions.get(guildId)?.player.unpause() ?? false; }
export function clearMusicQueue(guildId) {
  const session = sessions.get(guildId);
  if (!session) return false;
  session.queue = []; session.repeat = 'off'; session.streamAbortController?.abort(); session.streamAbortController = null; session.ffmpeg?.kill('SIGKILL'); session.ffmpeg = null; session.current = null; session.player.stop(true);
  return true;
}
export function shuffleMusicQueue(guildId) {
  const session = sessions.get(guildId);
  if (!session) return 0;
  session.queue = shuffleItems(session.queue);
  return session.queue.length;
}
export function setMusicRepeat(guildId, mode) {
  const session = sessions.get(guildId);
  if (!session || !['off', 'track', 'queue'].includes(mode)) return false;
  session.repeat = mode; return true;
}
export function leaveMusicVoice(guildId) {
  const session = sessions.get(guildId);
  if (!session) return false;
  session.queue = []; session.current = null; session.streamAbortController?.abort(); session.streamAbortController = null; session.ffmpeg?.kill('SIGKILL'); session.ffmpeg = null; session.player.stop(true);
  session.connection?.destroy(); sessions.delete(guildId); return true;
}
