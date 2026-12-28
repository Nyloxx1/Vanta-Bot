import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { getQuestBoard, claimCompletedQuests } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('quests')
  .setDescription('View your daily and weekly VANTA quests.');

export async function execute(interaction) {
  const quests = getQuestBoard(interaction.guildId, interaction.user.id);
  const sections = ['daily', 'weekly'].map(period => {
    const title = period === 'daily' ? '☀️ Daily quests' : '📅 Weekly quests';
    const lines = quests[period].map(quest => {
      const status = quest.claimed ? '✅ Reward claimed' : quest.completed ? '🎁 Ready to claim' : '▫️ In progress';
      return '**' + quest.title + '** — ' + quest.description + '\n' +
        quest.progress + '/' + quest.target + ' · **' + quest.reward + ' V-Coins** · ' + status;
    });
    return '**' + title + '**\n' + lines.join('\n\n');
  });
  const ready = [...quests.daily, ...quests.weekly].some(quest => quest.completed && !quest.claimed);
  const embed = new EmbedBuilder()
    .setColor(0x8b5cf6)
    .setTitle('◈ VANTA Quests')
    .setDescription(sections.join('\n\n'))
    .setFooter({ text: 'Daily quests reset at 00:00 UTC • Weekly quests reset Monday at 00:00 UTC' });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('vanta:quests:claimall').setLabel('Claim completed rewards').setEmoji('🎁').setStyle(ButtonStyle.Success).setDisabled(!ready)
  );
  return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
}

export async function handleComponent(interaction) {
  if (interaction.customId !== 'vanta:quests:claimall') return;
  const result = await claimCompletedQuests(interaction.guildId, interaction.user.id);
  if (!result.claimedCount) return interaction.reply({ content: 'You have no completed quest rewards to claim yet.', ephemeral: true });
  return interaction.reply({
    content: '🎉 Claimed **' + result.claimedCount + '** quest reward(s) for **' + result.totalReward.toLocaleString() + ' V-Coins**! Your new balance is **' + result.balance.toLocaleString() + ' V-Coins**.',
    ephemeral: true,
  });
}
