import { useEffect, useState } from 'react';

function Icon({ name }) {
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z"/></>,
    arrow: <path d="m9 18 6-6-6-6"/>,
    plus: <path d="M12 5v14m-7-7h14"/>,
    logout: <><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function Avatar({ user }) {
  if (user.avatar) return <img className="avatar" src={`https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=96`} alt="" />;
  return <div className="avatar avatar-fallback">{user.username.slice(0, 1).toUpperCase()}</div>;
}

export default function App() {
  const [auth, setAuth] = useState(null);
  const [guilds, setGuilds] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/me').then((r) => r.json()),
      fetch('/api/guilds').then(async (r) => r.ok ? r.json() : { guilds: [] }),
    ]).then(([me, data]) => {
      setAuth(me);
      setGuilds(data.guilds || []);
    }).catch(() => setError('Could not connect to the VANTA dashboard API.'))
      .finally(() => setLoading(false));
  }, []);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.reload();
  }

  if (loading) return <main className="loading-screen"><div className="brand-mark">V</div><span>Loading VANTA</span></main>;
  if (error) return <main className="center-screen"><div className="brand-mark">V</div><h1>Connection problem</h1><p>{error}</p><button onClick={() => window.location.reload()}>Try again</button></main>;

  if (!auth?.authenticated) return (
    <main className="login-screen">
      <div className="login-card">
        <div className="brand-lockup"><div className="brand-mark">V</div><span>VANTA</span></div>
        <div className="eyebrow">DISCORD MANAGEMENT</div>
        <h1>Your servers.<br/><span>One clear view.</span></h1>
        <p>Manage your Discord communities from one calm, organised dashboard.</p>
        <a className="discord-button" href="/api/auth/discord">Continue with Discord <span>↗</span></a>
        <div className="login-foot"><span className="status-dot"/> Secure Discord sign-in</div>
      </div>
      <div className="login-decoration"><div className="orb orb-one"/><div className="orb orb-two"/><div className="decoration-grid"/></div>
    </main>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup"><div className="brand-mark">V</div><span>VANTA</span></div>
        <div className="workspace-label">WORKSPACE</div>
        <button className="nav-item active"><Icon name="overview"/> Overview</button>
        <button className="nav-item" disabled><Icon name="shield"/> Moderation <small>soon</small></button>
        <button className="nav-item" disabled><Icon name="users"/> Members <small>soon</small></button>
        <button className="nav-item" disabled><Icon name="settings"/> Settings <small>soon</small></button>
        <div className="sidebar-bottom">
          <div className="user-row"><Avatar user={auth.user}/><div><strong>{auth.user.globalName}</strong><span>@{auth.user.username}</span></div></div>
          <button className="logout-button" onClick={logout}><Icon name="logout"/> Sign out</button>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar"><div><span className="breadcrumb">Workspace</span><Icon name="arrow"/><strong>Overview</strong></div><div className="connection"><span className="status-dot"/> Connected</div></header>
        <section className="page-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>Good to see you, {auth.user.globalName}.</h1><p>Choose a server to get started with VANTA.</p></div><div className="server-count">{guilds.length}<span>manageable servers</span></div></section>
        <section className="section-heading"><div><h2>Your servers</h2><p>Servers where you have Manage Server or Administrator access.</p></div></section>
        {guilds.length ? <div className="server-grid">{guilds.map((guild) => <button className={`server-card ${selected?.id === guild.id ? 'selected' : ''}`} key={guild.id} onClick={() => setSelected(guild)}><div className="guild-avatar">{guild.icon ? <img src={`https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128`} alt=""/> : guild.name.slice(0, 1).toUpperCase()}</div><div className="guild-info"><strong>{guild.name}</strong><span>{guild.owner ? 'Server owner' : 'Administrator access'}</span></div><Icon name="arrow"/></button>)}</div> : <div className="empty-state"><div className="empty-icon"><Icon name="users"/></div><h3>No manageable servers found</h3><p>You'll see servers here when your Discord account has Manage Server or Administrator permissions.</p></div>}
        {selected && <div className="selection-note"><span className="status-dot"/> Selected <strong>{selected.name}</strong><span className="selection-hint">Server settings and modules are the next dashboard milestone.</span></div>}
        <footer className="page-footer">VANTA Dashboard <span>Early access · More controls are being built</span></footer>
      </main>
    </div>
  );
}
