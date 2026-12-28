import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { giveReputation, getReputation, getReputationPrivacy, setReputationPrivacy, getReputationLeaderboard, getReputationEntries, removeReputationEntry } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('reputation')
  .setDescription('Give and view positive community reputation.')
  .addSubcommand(sub => sub.setName('give').setDescription('Recognise a helpful server member.')
    .addUserOption(option => option.setName('member').setDescription('Member to recognise').setRequired(true))
    .addStringOption(option => option.setName('reason').setDescription('Why they deserve recognition').setMinLength(3).setMaxLength(120).setRequired(true)))
  .addSubcommand(sub => sub.setName('view').setDescription('View a member reputation score.')
    .addUserOption(option => option.setName('member').setDescription('Member to view')))
  .addSubcommand(sub => sub.setName('leaderboard').setDescription('Show the server reputation leaderboard.'))
  .addSubcommand(sub => sub.setName('review').setDescription('Staff: review recent reputation endorsements.')
    .addUserOption(option => option.setName('member').setDescription('Filter by member')))
  .addSubcommand(sub => sub.setName('remove').setDescription('Staff: remove an abusive or invalid endorsement.')
    .addStringOption(option => option.setName('entry_id').setDescription('Entry ID from reputation review').setRequired(true).setMaxLength(20))
    .addStringOption(option => option.setName('reason').setDescription('Reason for moderation').setRequired(true).setMinLength(3).setMaxLength(300)))
  .addSubcommand(sub => sub.setName('privacy').setDescription('Choose whether your reputation appears publicly.')
    .addStringOption(option => option.setName('visibility').setDescription('Reputation visibility').setRequired(true)
      .addChoices({ name: 'Public', value: 'public' }, { name: 'Private', value: 'private' })));

function safeText(value) { return String(value ?? '').replace(/@/g, '@\u200b').trim(); }
function formatDuration(milliseconds) {
  const minutes = Math.ceil(milliseconds / 60000);
  if (minutes < 60) return minutes + ' minute(s)';
  const hours = Math.ceil(minutes / 60);
  if (hours < 48) return hours + ' hour(s)';
  return Math.ceil(hours / 24) + ' day(s)';
}

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Reputation is available inside servers.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  if (sub === 'review' || sub === 'remove') {
    if (!interaction.memberPermissions?.has('ManageMessages')) return interaction.reply({ content: 'You need Manage Messages to moderate reputation entries.', ephemeral: true });
    if (sub === 'review') {
      const target = interaction.options.getUser('member');
      const entries = getReputationEntries(interaction.guildId, target?.id, 10);
      if (!entries.length) return interaction.reply({ content: 'No reputation endorsements found.', ephemeral: true });
      const lines = await Promise.all(entries.map(async entry => {
        const [giver, recipient] = await Promise.all([
          interaction.guild.members.fetch(entry.giverId).catch(() => null),
          interaction.guild.members.fetch(entry.targetId).catch(() => null),
        ]);
        return '**' + entry.id + '** — ' + safeText(giver?.displayName || 'Former member') + ' → ' + safeText(recipient?.displayName || 'Former member') + '\\n' + safeText(entry.reason);
      }));
      return interaction.reply({ content: '**Recent reputation endorsements**\\n' + lines.join('\\n\\n'), ephemeral: true, allowedMentions: { parse: [] } });
    }
    const result = await removeReputationEntry(interaction.guildId, interaction.options.getString('entry_id'), interaction.user.id, interaction.options.getString('reason'));
    if (!result.ok) return interaction.reply({ content: 'That reputation entry was not found. Use /reputation review to get a valid ID.', ephemeral: true });
    return interaction.reply({ content: '🛡️ Removed **' + result.entry.id + '**. The moderation action and reason have been recorded.', ephemeral: true });
  }
  if (sub === 'give') {
    const target = interaction.options.getUser('member');
    const reason = interaction.options.getString('reason');
    if (!target || target.bot) return interaction.reply({ content: 'You can only recognise another human server member.', ephemeral: true });
    if (target.id === interaction.user.id) return interaction.reply({ content: 'You cannot give reputation to yourself.', ephemeral: true });
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: 'That user is not a member of this server.', ephemeral: true });
    const result = await giveReputation({ guildId: interaction.guildId, giverId: interaction.user.id, targetId: target.id, reason });
    if (!result.ok && result.reason === 'private') return interaction.reply({ content: 'That member has chosen to keep their reputation private.', ephemeral: true });
    if (!result.ok && result.reason === 'cooldown') return interaction.reply({ content: 'You can give reputation again in **' + formatDuration(result.remaining) + '**. You can recognise one member every 24 hours, and the same member once every 30 days.', ephemeral: true });
    return interaction.reply({ content: '⭐ You recognised **' + safeText(member.displayName) + '** for: ' + safeText(reason) + '\nTheir reputation is now **' + result.reputation + '**.', allowedMentions: { parse: [] }, ephemeral: true });
  }
  if (sub === 'privacy') {
    const visibility = interaction.options.getString('visibility');
    await setReputationPrivacy(interaction.guildId, interaction.user.id, visibility);
    return interaction.reply({ content: visibility === 'private' ? '🔒 Your reputation is now hidden from public views and leaderboards.' : '🌐 Your reputation is now visible on profiles and leaderboards.', ephemeral: true });
  }
  if (sub === 'view') {
    const target = interaction.options.getUser('member') || interaction.user;
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: 'That user is not a member of this server.', ephemeral: true });
    const visibility = getReputationPrivacy(interaction.guildId, target.id);
    if (visibility === 'private' && target.id !== interaction.user.id) return interaction.reply({ content: '🔒 That member has made their reputation private.', ephemeral: true });
    const total = getReputation(interaction.guildId, target.id);
    const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle('⭐ Reputation')
      .setDescription((target.id === interaction.user.id ? 'Your' : safeText(target.username) + "'s") + ' server reputation')
      .setThumbnail(target.displayAvatarURL({ size: 256 }))
      .addFields({ name: 'Reputation', value: total.toLocaleString(), inline: true })
      .setFooter({ text: 'Earned through positive recognition from other members.' });
    return interaction.reply({ embeds: [embed], ephemeral: visibility === 'private' });
  }
  const entries = getReputationLeaderboard(interaction.guildId, 10);
  if (!entries.length) return interaction.reply({ content: 'There is no reputation leaderboard yet. Use /reputation give to recognise helpful members.', ephemeral: true });
  const lines = [];
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index];
    const member = await interaction.guild.members.fetch(entry.userId).catch(() => null);
    if (member) lines.push('**' + (lines.length + 1) + '.** ' + safeText(member.displayName) + ' — ⭐ **' + entry.reputation + '**');
  }
  if (!lines.length) return interaction.reply({ content: 'No leaderboard members could be found in this server.', ephemeral: true });
  const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle('🏆 Reputation leaderboard')
    .setDescription(lines.join('\n')).setFooter({ text: 'Only members with public reputation are shown.' });
  return interaction.reply({ embeds: [embed], allowedMentions: { parse: [] } });
}
