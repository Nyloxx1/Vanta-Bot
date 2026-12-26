import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import fileStoreFactory from 'session-file-store';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';

const app = express();
const port = Number(process.env.PORT || process.env.DASHBOARD_PORT || 3001);
const host = process.env.HOST || '0.0.0.0';
const clientId = process.env.DISCORD_CLIENT_ID;
const clientSecret = process.env.DASHBOARD_CLIENT_SECRET;
const redirectUri = process.env.DASHBOARD_REDIRECT_URI || `http://localhost:${port}/api/auth/callback`;
const sessionSecret = process.env.SESSION_SECRET;
const isProduction = process.env.NODE_ENV === 'production';
const root = dirname(fileURLToPath(import.meta.url));
const dataDir = join(root, '..', 'data');
const sessionDir = join(dataDir, 'sessions');
const FileStore = fileStoreFactory(session);

app.disable('x-powered-by');
app.set('trust proxy', isProduction ? 1 : false);
app.use(express.json({ limit: '32kb' }));

function requireLogin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'Login required.' });
  next();
}

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'vanta-dashboard-api' }));

app.get('/api/auth/discord', (req, res) => {
  const state = randomUUID();
  req.session.oauthState = state;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'identify guilds',
    state,
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

app.get('/api/auth/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) return res.status(400).send('Discord login was cancelled. You can close this tab and try again.');
  if (!code || !state || !req.session.oauthState || state !== req.session.oauthState) {
    return res.status(400).send('Invalid login state. Please return to VANTA and try again.');
  }
  delete req.session.oauthState;

  try {
    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        code: String(code),
        redirect_uri: redirectUri,
      }),
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) throw new Error('Discord token exchange failed.');

    const userResponse = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    const user = await userResponse.json();
    if (!userResponse.ok) throw new Error('Could not retrieve the Discord user.');

    const guildResponse = await fetch('https://discord.com/api/users/@me/guilds', {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    const guilds = await guildResponse.json();
    if (!guildResponse.ok || !Array.isArray(guilds)) throw new Error('Could not retrieve Discord servers.');

    const manageableGuilds = guilds
      .filter((guild) => {
        const permissions = BigInt(guild.permissions ?? '0');
        return (permissions & 0x8n) === 0x8n || (permissions & 0x20n) === 0x20n;
      })
      .map((guild) => ({ id: guild.id, name: guild.name, icon: guild.icon, owner: Boolean(guild.owner) }));

    req.session.user = {
      id: user.id,
      username: user.username,
      globalName: user.global_name || user.username,
      avatar: user.avatar,
    };
    req.session.guilds = manageableGuilds;
    res.redirect('/');
  } catch (err) {
    console.error('[dashboard oauth]', err.message);
    res.status(502).send('Discord login could not be completed. Please return to VANTA and try again.');
  }
});

app.get('/api/me', (req, res) => {
  if (!req.session.user) return res.json({ authenticated: false });
  res.json({ authenticated: true, user: req.session.user });
});

app.get('/api/guilds', requireLogin, (req, res) => {
  res.json({ guilds: req.session.guilds || [] });
});

app.post('/api/auth/logout', requireLogin, (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: 'Could not end the session.' });
    res.clearCookie('vanta.sid', { httpOnly: true, sameSite: 'lax', secure: isProduction });
    res.json({ ok: true });
  });
});

const dist = join(root, 'client', 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/.*/, (_req, res) => res.sendFile(join(dist, 'index.html')));
}

export function startDashboard() {
  if (!clientId || !clientSecret || !sessionSecret) {
    console.warn('[dashboard] Disabled: set DISCORD_CLIENT_ID, DASHBOARD_CLIENT_SECRET and SESSION_SECRET to enable it.');
    return null;
  }
  mkdirSync(sessionDir, { recursive: true });
  app.use(session({
    name: 'vanta.sid',
    secret: sessionSecret,
    store: new FileStore({ path: sessionDir, ttl: 60 * 60 * 8, retries: 0, reapInterval: 60 * 60 }),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: isProduction, maxAge: 1000 * 60 * 60 * 8 },
  }));
  return app.listen(port, host, () => {
    console.log(`[dashboard] Listening on http://${host}:${port}`);
  });
}

if (process.env.DASHBOARD_STANDALONE === 'true') startDashboard();
