const SESSION_COOKIE = 'vanta.sid';
const SESSION_TTL = 60 * 60 * 8;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

function cookieValue(request, name) {
  const cookie = request.headers.get('Cookie') || '';
  for (const part of cookie.split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return null;
}

function cookieHeader(value, maxAge = SESSION_TTL) {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function getSession(request, env) {
  const id = cookieValue(request, SESSION_COOKIE);
  if (!id) return { id: null, data: {} };
  const row = await env.VANTA_DB.prepare(
    'SELECT data, expires_at FROM dashboard_sessions WHERE id = ?'
  ).bind(id).first();
  if (!row || row.expires_at <= Math.floor(Date.now() / 1000)) {
    if (row) await env.VANTA_DB.prepare('DELETE FROM dashboard_sessions WHERE id = ?').bind(id).run();
    return { id: null, data: {} };
  }
  return { id, data: JSON.parse(row.data) };
}

async function saveSession(env, session) {
  if (!session.id) session.id = randomToken();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL;
  await env.VANTA_DB.prepare(
    'INSERT INTO dashboard_sessions (id, data, expires_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at'
  ).bind(session.id, JSON.stringify(session.data), expiresAt).run();
  return session.id;
}

async function clearSession(env, id) {
  if (id) await env.VANTA_DB.prepare('DELETE FROM dashboard_sessions WHERE id = ?').bind(id).run();
}

function hasManagePermission(guild) {
  try {
    const permissions = BigInt(guild.permissions ?? '0');
    return guild.owner || (permissions & 0x8n) === 0x8n || (permissions & 0x20n) === 0x20n;
  } catch {
    return false;
  }
}

async function handleApi(request, env, url) {
  if (!env.VANTA_DB) return json({ error: 'Dashboard database is not configured.' }, 503);
  const session = await getSession(request, env);

  if (url.pathname === '/api/health' && request.method === 'GET') {
    return json({ ok: true, service: 'vanta-dashboard-api' });
  }

  if (url.pathname === '/api/auth/discord' && request.method === 'GET') {
    if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET || !env.DASHBOARD_REDIRECT_URI) {
      return new Response('Discord OAuth is not configured.', { status: 503 });
    }
    session.data.oauthState = randomToken();
    const id = await saveSession(env, session);
    const params = new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID,
      redirect_uri: env.DASHBOARD_REDIRECT_URI,
      response_type: 'code',
      scope: 'identify guilds',
      state: session.data.oauthState,
    });
    return new Response(null, {
      status: 302,
      headers: { location: `https://discord.com/oauth2/authorize?${params}`, 'set-cookie': cookieHeader(id) },
    });
  }

  if (url.pathname === '/api/auth/callback' && request.method === 'GET') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (url.searchParams.has('error')) return new Response('Discord login was cancelled. You can close this tab and try again.', { status: 400 });
    if (!code || !state || !session.data.oauthState || state !== session.data.oauthState) {
      return new Response('Invalid login state. Please return to VANTA and try again.', { status: 400 });
    }
    delete session.data.oauthState;
    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.DISCORD_CLIENT_ID,
        client_secret: env.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: env.DASHBOARD_REDIRECT_URI,
      }),
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) {
      console.error('[dashboard oauth] Discord token exchange failed', tokenResponse.status);
      return new Response('Discord login could not be completed. Please return to VANTA and try again.', { status: 502 });
    }
    const headers = { authorization: `Bearer ${token.access_token}` };
    const [userResponse, guildResponse] = await Promise.all([
      fetch('https://discord.com/api/users/@me', { headers }),
      fetch('https://discord.com/api/users/@me/guilds', { headers }),
    ]);
    const user = await userResponse.json();
    const guilds = await guildResponse.json();
    if (!userResponse.ok || !guildResponse.ok || !Array.isArray(guilds)) {
      return new Response('Could not retrieve Discord account data.', { status: 502 });
    }
    session.data.user = {
      id: user.id,
      username: user.username,
      globalName: user.global_name || user.username,
      avatar: user.avatar,
    };
    session.data.guilds = guilds.filter(hasManagePermission).map((guild) => ({
      id: guild.id, name: guild.name, icon: guild.icon, owner: Boolean(guild.owner),
    }));
    const id = await saveSession(env, session);
    return new Response(null, { status: 302, headers: { location: '/', 'set-cookie': cookieHeader(id) } });
  }

  if (url.pathname === '/api/me' && request.method === 'GET') {
    if (!session.data.user) return json({ authenticated: false });
    return json({ authenticated: true, user: session.data.user });
  }

  if (url.pathname === '/api/guilds' && request.method === 'GET') {
    if (!session.data.user) return json({ error: 'Login required.' }, 401);
    return json({ guilds: session.data.guilds || [] });
  }

  if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
    if (!session.data.user) return json({ error: 'Login required.' }, 401);
    await clearSession(env, session.id);
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader('', 0) });
  }

  return json({ error: 'Not found.' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch (error) {
        console.error('[dashboard api]', error instanceof Error ? error.message : String(error));
        return json({ error: 'The dashboard API encountered an error.' }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
