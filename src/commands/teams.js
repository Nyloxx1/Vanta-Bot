import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { createTeam, getTeams, getTeam, getMemberTeam, joinTeam, leaveTeam, kickTeamMember, disbandTeam } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('teams')
  .setDescription('Create and manage persistent gaming teams.')
  .addSubcommand(s => s.setName('create').setDescription('Create your own team.')
    .addStringOption(o => o.setName('name').setDescription('Team name').setRequired(true).setMinLength(3).setMaxLength(32))
    .addStringOption(o => o.setName('tag').setDescription('Short 2–5 character team tag').setRequired(true).setMinLength(2).setMaxLength(5))
    .addIntegerOption(o => o.setName('size').setDescription('Maximum roster size').setMinValue(2).setMaxValue(20))
    .addStringOption(o => o.setName('description').setDescription('What your team plays').setMaxLength(200)))
  .addSubcommand(s => s.setName('list').setDescription('Browse active teams.'))
  .addSubcommand(s => s.setName('view').setDescription('View a team roster.').addStringOption(o => o.setName('id').setDescription('Team ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('join').setDescription('Join a team.').addStringOption(o => o.setName('id').setDescription('Team ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('leave').setDescription('Leave your current team.'))
  .addSubcommand(s => s.setName('kick').setDescription('Team owner: remove a member.')
    .addUserOption(o => o.setName('member').setDescription('Member to remove').setRequired(true)))
  .addSubcommand(s => s.setName('disband').setDescription('Team owner: disband your team.'));

function teamEmbed(team, guild) {
  const names = team.members.map(id => guild.members.cache.get(id)?.displayName || 'Former member');
  return new EmbedBuilder().setColor(0x8b5cf6).setTitle('🛡️ [' + team.tag + '] ' + team.name)
    .setDescription(team.description || 'No team description set.')
    .addFields(
      { name: 'Team ID', value: '`' + team.id + '`', inline: true },
      { name: 'Roster', value: team.members.length + '/' + team.maxMembers, inline: true },
      { name: 'Owner', value: '<@' + team.ownerId + '>', inline: true },
      { name: 'Members', value: names.map((name, index) => (team.members[index] === team.ownerId ? '👑 ' : '• ') + name).join('\n').slice(0, 1024) || 'No members.' },
    );
}

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Teams are only available inside servers.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  if (sub === 'create') {
    const result = await createTeam({ guildId: interaction.guildId, ownerId: interaction.user.id, name: interaction.options.getString('name'), tag: interaction.options.getString('tag'), maxMembers: interaction.options.getInteger('size') || 10, description: interaction.options.getString('description') || '' });
    if (result.error === 'already-in-team') return interaction.reply({ content: 'You are already in a team. Leave or disband it before creating another.', ephemeral: true });
    if (result.error === 'name-or-tag-taken') return interaction.reply({ content: 'That team name or tag is already being used in this server.', ephemeral: true });
    return interaction.reply({ content: '✅ Team created! Your team ID is `' + result.team.id + '`. Share it so members can join with /teams join.', embeds: [teamEmbed(result.team, interaction.guild)], ephemeral: true, allowedMentions: { parse: [] } });
  }
  if (sub === 'list') {
    const teams = getTeams(interaction.guildId).slice(0, 10);
    if (!teams.length) return interaction.reply({ content: 'No teams have been created yet. Use /teams create to start one.', ephemeral: true });
    const lines = teams.map(team => '**[' + team.tag + '] ' + team.name + '** — ' + team.members.length + '/' + team.maxMembers + ' members · `' + team.id + '`');
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('🛡️ Server teams').setDescription(lines.join('\n'))], ephemeral: true });
  }
  if (sub === 'view') {
    const team = getTeam(interaction.guildId, interaction.options.getString('id'));
    if (!team) return interaction.reply({ content: 'Team not found.', ephemeral: true });
    await interaction.guild.members.fetch({ user: team.members }).catch(() => null);
    return interaction.reply({ embeds: [teamEmbed(team, interaction.guild)], ephemeral: true, allowedMentions: { parse: [] } });
  }
  const current = getMemberTeam(interaction.guildId, interaction.user.id);
  if (sub === 'join') {
    const result = await joinTeam(interaction.guildId, interaction.options.getString('id'), interaction.user.id);
    const messages = { 'not-found': 'Team not found.', 'already-in-team': 'You are already in a team. Leave your current team first.', full: 'That team roster is full.' };
    if (result.error) return interaction.reply({ content: messages[result.error], ephemeral: true });
    return interaction.reply({ content: '✅ You joined **[' + result.team.tag + '] ' + result.team.name + '**.', ephemeral: true });
  }
  if (!current) return interaction.reply({ content: 'You are not currently in a team.', ephemeral: true });
  if (sub === 'leave') {
    const result = await leaveTeam(interaction.guildId, current.id, interaction.user.id);
    if (result.error === 'owner-must-disband') return interaction.reply({ content: 'You own this team. Transfer leadership is not available yet, so use /teams disband if you want to close it.', ephemeral: true });
    return interaction.reply({ content: 'You left **[' + current.tag + '] ' + current.name + '**.', ephemeral: true });
  }
  if (sub === 'kick') {
    const member = interaction.options.getUser('member');
    const result = await kickTeamMember(interaction.guildId, current.id, interaction.user.id, member.id);
    const messages = { 'not-owner': 'Only the team owner can remove members.', 'not-member': 'That user is not a removable member of your team.' };
    if (result.error) return interaction.reply({ content: messages[result.error] || 'Could not remove that member.', ephemeral: true });
    return interaction.reply({ content: 'Removed <@' + member.id + '> from **' + current.name + '**.', ephemeral: true, allowedMentions: { parse: [] } });
  }
  const result = await disbandTeam(interaction.guildId, current.id, interaction.user.id);
  if (result.error === 'not-owner') return interaction.reply({ content: 'Only the team owner can disband it.', ephemeral: true });
  return interaction.reply({ content: '🛑 **' + current.name + '** has been disbanded.', ephemeral: true });
}
