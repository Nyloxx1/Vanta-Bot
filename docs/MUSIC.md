# VANTA Music

VANTA Music provides per-server voice playback from the Audius catalogue. It uses Audius' documented search, resolve, track and stream API endpoints; it does not scrape music websites or extract audio from Spotify/YouTube.

## Commands

- `/music play query:<track, artist or Audius URL>` — search and play the first match, or resolve a direct Audius track link. Autocomplete lets members choose a specific result.
- `/music search query:<text>` — show matching tracks.
- `/music queue` — show the current track and up to ten upcoming tracks.
- `/music nowplaying` — show the current track.
- `/music skip`, `/music pause`, `/music resume`
- `/music stop` — stop playback and clear the queue.
- `/music shuffle` — shuffle upcoming tracks.
- `/music repeat mode:<off|track|queue>`
- `/music leave` — stop and disconnect.
- `/music terms` — show Audius Terms of Use, API Terms and Privacy Policy.

Members must be in a voice channel. VANTA needs **Connect** and **Speak** in that channel. The bot already requests the Guild Voice States gateway intent.

## Provider and content rules

Audius is the initial playback catalogue. The bot uses the official Audius API and only plays tracks returned as streamable by the API. It does not attempt to bypass creator API-streaming restrictions. Track streams are piped through FFmpeg into Discord voice in real time; VANTA does not save or locally host audio files. FFmpeg converts playback to 48 kHz stereo Opus using the music application mode, high encoder complexity, variable bitrate and a 160 kbps target to reduce avoidable transcoding loss.

Spotify playlist importing is not included. Spotify links cannot be used as a source for rebroadcasting Spotify audio into Discord. VANTA Music is independent of Spotify. Use `/music terms` to view the [Audius Terms of Use](https://audius.co/documents/TermsOfUse.pdf), [Audius API Terms](https://redirect.audius.co/documents/ApiTerms.pdf) and [Audius Privacy Policy](https://audius.co/legal/privacy-policy).

Audius read-only API requests work without credentials, but an Audius API key is recommended for higher request limits. Create one through the Audius developer portal and set:

```env
AUDIOUS_API_KEY=your_audius_api_key
```

The key is optional and must not be committed to Git.

## Runtime requirements and limitations

- Node.js 22.12.0 or newer. VANTA pins a DAVE-capable `@discordjs/voice` release for current Discord voice encryption.
- The project installs `@discordjs/voice` and `ffmpeg-static`. The latter bundles an FFmpeg executable for supported platforms.
- Set `FFMPEG_PATH` only if the host needs a specific FFmpeg binary path.
- Queues and repeat mode are held in memory per guild, with a maximum of 50 upcoming tracks. A bot restart clears active playback sessions and queues.
- Playback controls are limited to members in the voice channel where VANTA is currently playing.
- Use one bot process with the existing SQLite deployment model. Voice sessions are not shared between multiple bot processes.
- Audius API/network availability and each track's streaming availability can affect playback.

After pulling the feature, run `npm install`, then `npm run check`, `npm test`, and `npm run commands:deploy` for the development server.
