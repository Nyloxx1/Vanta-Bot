import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getEconomyHistory } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('history')
  .setDescription('View your recent V-Coins transactions.')
  .addIntegerOption(option => option.setName('page').setDescription('History page').setMinValue(1).setMaxValue(100).setRequired(false));

const labels = {
  credit: 'Balance credit',
  debit: 'Balance debit',
  daily: 'Daily reward',
  work: 'Work reward',
  purchase: 'Shop purchase',
  transfer_in: 'Received',
  transfer_out: 'Sent',
  quest_daily: 'Daily quest reward',
  quest_weekly: 'Weekly quest reward',
};

export async function execute(interaction) {
  const page = interaction.options.getInteger('page') || 1;
  const entries = getEconomyHistory(interaction.guildId, interaction.user.id, 10, (page - 1) * 10);
  if (!entries.length) {
    return interaction.reply({ content: page === 1 ? 'You have no V-Coins transactions yet.' : 'There are no transactions on that page.', ephemeral: true });
  }
  const lines = entries.map(entry => {
    const outgoing = ['debit', 'purchase', 'transfer_out'].includes(entry.type);
    const sign = outgoing ? '−' : '+';
    const other = entry.counterpartyId ? ' · <@' + entry.counterpartyId + '>' : '';
    const date = Math.floor(new Date(entry.createdAt).getTime() / 1000);
    return '**' + (labels[entry.type] || 'Transaction') + '** · ' + sign + entry.amount.toLocaleString() + ' V-Coins' + other + '\n<t:' + date + ':R> · Balance: ' + entry.balance.toLocaleString();
  });
  const embed = new EmbedBuilder()
    .setColor(0x8b5cf6)
    .setTitle('◈ V-Coins transaction history')
    .setDescription(lines.join('\n\n'))
    .setFooter({ text: 'Page ' + page + ' • Only you can see this history' });
  return interaction.reply({ embeds: [embed], ephemeral: true, allowedMentions: { parse: [] } });
}
