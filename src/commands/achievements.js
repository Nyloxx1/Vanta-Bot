import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getAchievementStats, getSeasonXp, getXp } from '../lib/store.js';
import { getAchievementProgress } from '../lib/profile-achievements.js';

export const data = new SlashCommandBuilder()
  .setName('achievements')
  .setDescription('View your earned badges and achievement progress.')
  .addUserOption(option => option.setName('member').setDescription('View another member'));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Achievements are available inside servers.', ephemeral: true });
  const target = interaction.options.getUser('member') || interaction.user;
  const profile = (await import('../lib/store.js')).getMemberProfile(interaction.guildId, target.id);
  if (profile.visibility === 'private' && target.id !== interaction.user.id) {
    return interaction.reply({ content: '🔒 That member has set their profile to private.', ephemeral: true });
  }
  const xp = getXp(interaction.guildId, target.id);
  const stats = getAchievementStats(interaction.guildId, target.id);
  const seasonXp = getSeasonXp(interaction.guildId, target.id);
  const achievements = getAchievementProgress(xp.level, stats, seasonXp);
  const groups = ['Progression', 'Community', 'Gaming', 'Challenges', 'Seasonal'];
  const fields = groups.map(category => {
    const items = achievements.filter(item => item.category === category);
    const lines = items.map(item => {
      const status = item.unlocked ? '✅' : '▫️';
      return status + ' ' + item.emoji + ' **' + item.name + '** — ' + item.progress.toLocaleString() + '/' + item.target.toLocaleString();
    });
    return { name: category, value: lines.join('\\n') || 'No achievements in this category.', inline: false };
  });
  const unlocked = achievements.filter(item => item.unlocked).length;
  const embed = new EmbedBuilder().setColor(0x8b5cf6)
    .setTitle('🏅 ' + (target.id === interaction.user.id ? 'Your achievements' : target.username + "'s achievements"))
    .setDescription('**' + unlocked + '/' + achievements.length + '** achievements unlocked. Progress is tracked separately in each server.')
    .addFields(fields)
    .setThumbnail(target.displayAvatarURL({ size: 256 }))
    .setFooter({ text: 'Earn badges by participating in the community, gaming, quests and seasonal events.' });
  return interaction.reply({ embeds: [embed], ephemeral: profile.visibility === 'private', allowedMentions: { parse: [] } });
}
