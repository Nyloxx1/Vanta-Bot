import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { createLfgPost, getLfgPosts, getLfgPost, joinLfgPost, leaveLfgPost, closeLfgPost } from '../lib/store.js';
import { validateLfgPost } from '../lib/lfg.js';

export const data = new SlashCommandBuilder()
  .setName('lfg')
  .setDescription('Find players and organize a gaming group.')
  .addSubcommand(s => s.setName('create').setDescription('Create a group listing.').addStringOption(o => o.setName('game').setDescription('Game name').setRequired(true).setMaxLength(40)).addStringOption(o => o.setName('title').setDescription('What are you looking to play?').setRequired(true).setMaxLength(80)).addIntegerOption(o => o.setName('slots').setDescription('Total players including you').setRequired(true).setMinValue(2).setMaxValue(20)).addStringOption(o => o.setName('details').setDescription('Platform, region, rank or other details').setMaxLength(300)))
  .addSubcommand(s => s.setName('list').setDescription('Show open gaming groups.'))
  .addSubcommand(s => s.setName('join').setDescription('Join a gaming group.').addStringOption(o => o.setName('id').setDescription('LFG ID').setRequired(true).setMaxLength(12)))
  .addSubcommand(s => s.setName('leave').setDescription('Leave a gaming group.').addStringOption(o => o.setName('id').setDescription('LFG ID').setRequired(true).setMaxLength(12)))
  .addSubcommand(s => s.setName('close').setDescription('Close a group you created.').addStringOption(o => o.setName('id').setDescription('LFG ID').setRequired(true).setMaxLength(12)));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Gaming groups only work inside a server.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  if (sub === 'create') {
    const game = interaction.options.getString('game').trim();
    const title = interaction.options.getString('title').trim();
    const slots = interaction.options.getInteger('slots');
    const details = interaction.options.getString('details')?.trim() || '';
    if (!validateLfgPost(game, title, slots)) return interaction.reply({ content: 'Check the game, title and player count.', ephemeral: true });
    const active = getLfgPosts(interaction.guildId).filter(post => post.ownerId === interaction.user.id);
    if (active.length >= 3) return interaction.reply({ content: 'You can have up to three open group listings at once.', ephemeral: true });
    const post = await createLfgPost({ guildId: interaction.guildId, ownerId: interaction.user.id, game, title, details, slots });
    return interaction.reply({ content: '🎮 Created **' + post.id + '** — **' + game + '**: ' + title + '. Players can join with /lfg join id:' + post.id + '.', ephemeral: true });
  }
  if (sub === 'list') {
    const posts = getLfgPosts(interaction.guildId).slice(-10).reverse();
    if (!posts.length) return interaction.reply({ content: 'No open gaming groups right now. Create one with /lfg create.', ephemeral: true });
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('Open gaming groups')
      .setDescription(posts.map(post => '**' + post.id + ' • ' + post.game + '**\n' + post.title + '\nHost: <@' + post.ownerId + '> • Players: ' + post.players.length + '/' + post.slots + (post.details ? '\n' + post.details : '')).join('\n\n'))
      .setFooter({ text: 'Join with /lfg join • Showing up to 10 recent groups' });
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }
  const id = interaction.options.getString('id').trim().toUpperCase();
  const post = getLfgPost(interaction.guildId, id);
  if (!post) return interaction.reply({ content: 'I could not find that group in this server.', ephemeral: true });
  if (sub === 'join') {
    const result = await joinLfgPost(interaction.guildId, id, interaction.user.id);
    if (result.error) return interaction.reply({ content: ({ closed: 'That group is closed.', full: 'That group is full.', 'already-joined': 'You are already in that group.', 'not-found': 'Group not found.' })[result.error] || 'Could not join that group.', ephemeral: true });
    return interaction.reply({ content: '✅ You joined **' + id + '** (' + result.post.players.length + '/' + result.post.slots + ' players).', ephemeral: true });
  }
  if (sub === 'leave') {
    const result = await leaveLfgPost(interaction.guildId, id, interaction.user.id);
    if (result.error) return interaction.reply({ content: ({ closed: 'That group is closed.', 'not-joined': 'You are not in that group.', 'not-found': 'Group not found.' })[result.error] || 'Could not leave that group.', ephemeral: true });
    return interaction.reply({ content: result.post.status === 'closed' ? 'The group was closed because its host left.' : 'You left **' + id + '**.', ephemeral: true });
  }
  const result = await closeLfgPost(interaction.guildId, id, interaction.user.id);
  if (result.error) return interaction.reply({ content: result.error === 'not-owner' ? 'Only the host can close this group.' : 'That group is already closed.', ephemeral: true });
  return interaction.reply({ content: 'Closed gaming group **' + id + '**.', ephemeral: true });
}
