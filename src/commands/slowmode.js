import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
export const data = new SlashCommandBuilder().setName('slowmode').setDescription('Set the current channel slowmode.').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addIntegerOption(o => o.setName('seconds').setDescription('0 to disable; maximum 21600').setMinValue(0).setMaxValue(21600).setRequired(true));
export async function execute(interaction) {
  const channel = interaction.channel;
  if (![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) return interaction.reply({ content: 'Slowmode can only be set in text channels.', ephemeral: true });
  const seconds = interaction.options.getInteger('seconds');
  await channel.setRateLimitPerUser(seconds, `Slowmode changed by ${interaction.user.tag}`);
  await interaction.reply({ content: seconds ? `Slowmode set to **${seconds} seconds**.` : 'Slowmode disabled.' });
}
