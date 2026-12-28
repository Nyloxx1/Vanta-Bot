import {
  EmbedBuilder,
  ModalBuilder,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} from 'discord.js';
import { getMemberProfile, updateMemberProfile, getXp, getReputation, getReputationPrivacy, getAchievementStats, getBestSeasonXp } from '../lib/store.js';
import { getProfileAchievements } from '../lib/profile-achievements.js';

export const data = new SlashCommandBuilder()
  .setName('profile')
  .setDescription('View and customise your server profile.')
  .addSubcommand(s => s.setName('view').setDescription('View a member profile.').addUserOption(o => o.setName('member').setDescription('Member to view')))
  .addSubcommand(s => s.setName('edit').setDescription('Edit your profile using a form.'))
  .addSubcommand(s => s.setName('privacy').setDescription('Choose whether your profile is public or private.')
    .addStringOption(o => o.setName('visibility').setDescription('Who can view your profile?').setRequired(true)
      .addChoices({ name: 'Public', value: 'public' }, { name: 'Private', value: 'private' })));

function safeText(value) {
  return String(value || '').replace(/@/g, '@\u200b').trim();
}

function buildProfileEmbed(user, profile, xp, reputation, stats, seasonXp) {
  const badges = getProfileAchievements(xp.level, stats, seasonXp);
  const embed = new EmbedBuilder()
    .setColor(0x8b5cf6)
    .setAuthor({ name: user.tag || user.username, iconURL: user.displayAvatarURL() })
    .setTitle((profile.title ? safeText(profile.title) + ' • ' : '') + 'Member Profile')
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .setDescription(safeText(profile.bio) || 'This member has not added a bio yet.')
    .addFields(
      { name: 'Level', value: String(xp.level), inline: true },
      { name: 'Total XP', value: xp.xp.toLocaleString(), inline: true },
      { name: 'Reputation', value: reputation === null ? '🔒 Private' : '⭐ ' + reputation.toLocaleString(), inline: true },
      { name: 'Favourite game', value: safeText(profile.favoriteGame) || 'Not set', inline: true },
      { name: 'Platform', value: safeText(profile.platform) || 'Not set', inline: true },
      { name: 'Game username / ID', value: safeText(profile.gameUsername) || 'Not set', inline: true },
      { name: 'Rank', value: safeText(profile.gameRank) || 'Not set', inline: true },
      { name: 'Achievements', value: badges.length ? badges.map(item => item.emoji + ' **' + item.name + '**').join('\n') : 'No badges earned yet.', inline: false },
    )
    .setFooter({ text: 'VANTA Profile • ' + (profile.visibility === 'private' ? 'Private profile' : 'Server profile') });
  return embed;
}

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Profiles are available inside servers.', ephemeral: true });
  const sub = interaction.options.getSubcommand();

  if (sub === 'edit') {
    const profile = getMemberProfile(interaction.guildId, interaction.user.id);
    const modal = new ModalBuilder()
      .setCustomId('vanta:profile:edit')
      .setTitle('Edit your VANTA profile');
    const makeInput = (id, label, style, maxLength, value) => {
      const input = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(false).setMaxLength(maxLength);
      if (value) input.setValue(value);
      return input;
    };
    const bio = makeInput('bio', 'Short bio', TextInputStyle.Paragraph, 250, profile.bio);
    const game = makeInput('game', 'Favourite game', TextInputStyle.Short, 40, profile.favoriteGame);
    const platform = makeInput('platform', 'Platform (PC, PlayStation, Xbox...)', TextInputStyle.Short, 40, profile.platform);
    const title = makeInput('title', 'Display title', TextInputStyle.Short, 32, profile.title);
    const gameDetails = makeInput('gameDetails', 'Player ID | rank (e.g. Alex | Diamond)', TextInputStyle.Short, 90, [profile.gameUsername, profile.gameRank].filter(Boolean).join(' | '));
    modal.addComponents(
      new ActionRowBuilder().addComponents(bio),
      new ActionRowBuilder().addComponents(game),
      new ActionRowBuilder().addComponents(platform),
      new ActionRowBuilder().addComponents(title),
      new ActionRowBuilder().addComponents(gameDetails),
    );
    return interaction.showModal(modal);
  }

  if (sub === 'privacy') {
    const visibility = interaction.options.getString('visibility');
    await updateMemberProfile(interaction.guildId, interaction.user.id, { visibility });
    return interaction.reply({ content: visibility === 'private' ? '🔒 Your profile is now private. Only you can view its details.' : '🌐 Your profile is now visible to server members.', ephemeral: true });
  }

  const target = interaction.options.getUser('member') || interaction.user;
  const profile = getMemberProfile(interaction.guildId, target.id);
  if (profile.visibility === 'private' && target.id !== interaction.user.id) {
    return interaction.reply({ content: '🔒 That member has set their profile to private.', ephemeral: true });
  }
  const xp = getXp(interaction.guildId, target.id);
  const reputation = getReputationPrivacy(interaction.guildId, target.id) === 'private' && target.id !== interaction.user.id ? null : getReputation(interaction.guildId, target.id);
  const stats = getAchievementStats(interaction.guildId, target.id);
  const seasonXp = getBestSeasonXp(interaction.guildId, target.id);
  return interaction.reply({ embeds: [buildProfileEmbed(target, profile, xp, reputation, stats, seasonXp)], ephemeral: profile.visibility === 'private', allowedMentions: { parse: [] } });
}

export async function handleModalSubmit(interaction) {
  if (!interaction.guild || interaction.customId !== 'vanta:profile:edit') {
    return interaction.reply({ content: 'That profile form is invalid or expired.', ephemeral: true });
  }
  const [gameUsername = '', gameRank = ''] = interaction.fields.getTextInputValue('gameDetails').split('|').map(value => value.trim());
  const patch = {
    bio: interaction.fields.getTextInputValue('bio'),
    favoriteGame: interaction.fields.getTextInputValue('game'),
    platform: interaction.fields.getTextInputValue('platform'),
    title: interaction.fields.getTextInputValue('title'),
    gameUsername: gameUsername.slice(0, 48),
    gameRank: gameRank.slice(0, 40),
  };
  await updateMemberProfile(interaction.guildId, interaction.user.id, patch);
  return interaction.reply({ content: '✅ Your VANTA profile has been updated. Use **/profile view** to see it.', ephemeral: true });
}
