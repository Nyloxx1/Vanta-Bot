import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { readdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { auditGuild } from '../lib/server-config.js';
import { getGuildSettings } from '../lib/store.js';
import { getDatabase } from '../infrastructure/database/connection.js';

export const data = new SlashCommandBuilder()
  .setName('serverhealth')
  .setDescription('Audit VANTA permissions, database and server configuration.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);

export async function execute(i) {
  if (!i.guild) return i.reply({ content: 'Use this command inside a server.', ephemeral: true });
  await i.deferReply({ ephemeral: true });
  const guild = i.guild, settings = getGuildSettings(guild.id);
  const audit = auditGuild(guild, settings), bot = guild.members.me;
  const checks = [
    ['Manage Channels', PermissionFlagsBits.ManageChannels],
    ['Manage Roles', PermissionFlagsBits.ManageRoles],
    ['Move Members', PermissionFlagsBits.MoveMembers],
    ['View Channels', PermissionFlagsBits.ViewChannel],
    ['Send Messages', PermissionFlagsBits.SendMessages],
    ['Read Message History', PermissionFlagsBits.ReadMessageHistory],
  ];
  const missing = checks.filter(([, permission]) => !bot?.permissions.has(permission)).map(([name]) => name);
  const warnings = [...audit.warnings, ...missing.map(name => 'VANTA is missing ' + name + '.')];
  if (!settings.logChannelId) warnings.push('No log channel is configured.');
  if (!settings.staffRoleId) warnings.push('No staff role is configured for private channel templates.');

  let databaseStatus = 'Unavailable';
  try {
    databaseStatus = getDatabase().pragma('quick_check', { simple: true });
    if (databaseStatus !== 'ok') warnings.push('SQLite quick_check reported: ' + databaseStatus + '.');
  } catch { warnings.push('VANTA could not run the SQLite quick check.'); }

  let backupStatus = 'No verified backup found';
  try {
    const directory = resolve(process.env.DATABASE_BACKUP_DIR || './data/backups');
    const files = (await readdir(directory)).filter(file => /^vanta-.*\.sqlite$/.test(file));
    const entries = await Promise.all(files.map(async file => ({ file, info: await stat(resolve(directory, file)) })));
    entries.sort((a, b) => b.info.mtimeMs - a.info.mtimeMs);
    if (entries[0]) {
      const ageHours = Math.max(0, Math.floor((Date.now() - entries[0].info.mtimeMs) / 3600000));
      backupStatus = entries[0].file + ' · ' + ageHours + 'h ago';
      if (ageHours > 24) warnings.push('The latest local database backup is older than 24 hours.');
    } else warnings.push('No local database backup was found. Run npm run db:backup.');
  } catch { warnings.push('The database backup directory is unavailable. Run npm run db:backup and verify persistent storage.'); }

  const embed = new EmbedBuilder().setColor(warnings.length ? 0xE0A030 : 0x35B86B)
    .setTitle('VANTA • Server health')
    .setDescription('Scanned ' + guild.roles.cache.size + ' roles and ' + guild.channels.cache.size + ' channels.')
    .addFields(
      { name: 'Database', value: databaseStatus, inline: true },
      { name: 'Latest local backup', value: backupStatus.slice(0, 100), inline: true },
      { name: 'Bot permissions', value: missing.length ? 'Missing: ' + missing.join(', ') : 'Core permissions available' },
      { name: 'Configuration warnings', value: warnings.slice(0, 8).map(item => '⚠️ ' + item).join('\n').slice(0, 1000) || 'No obvious issues found.' },
      { name: 'Channel roles', value: 'Member: ' + (settings.memberRoleId ? '<@&' + settings.memberRoleId + '>' : 'Not set') + '\nStaff: ' + (settings.staffRoleId ? '<@&' + settings.staffRoleId + '>' : 'Not set'), inline: true },
      { name: 'Verification', value: audit.verificationConfigured ? 'Configured' : 'Not configured', inline: true },
    ).setTimestamp();
  return i.editReply({ embeds: [embed] });
}
