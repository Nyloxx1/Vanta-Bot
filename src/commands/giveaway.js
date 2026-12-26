import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { createGiveaway } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('giveaway')
  .setDescription('Start a simple reaction-entry giveaway.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addStringOption(option => option.setName('prize').setDescription('Prize description').setRequired(true).setMaxLength(150))
  .addIntegerOption(option => option.setName('minutes').setDescription('Duration in minutes').setMinValue(1).setMaxValue(10080).setRequired(true));

export async function execute(interaction) {
  const prize = interaction.options.getString('prize');
  const minutes = interaction.options.getInteger('minutes');
  const message = await interaction.channel.send({
    content: '🎉 **GIVEAWAY**\\nPrize: **' + prize + '**\\nReact with 🎉 to enter! Ends in ' + minutes + ' minute(s).',
    allowedMentions: { parse: [] },
  });
  await message.react('🎉');
  await createGiveaway({
    id: message.id,
    guildId: interaction.guildId,
    channelId: interaction.channelId,
    prize,
    endsAt: Date.now() + minutes * 60000,
    ended: false,
  });
  await interaction.reply({ content: 'Giveaway created: ' + message.url, ephemeral: true });
}
