import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
export const data = new SlashCommandBuilder().setName('unlock').setDescription('Restore the default send-message permission here.').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(300));
export async function execute(interaction) {
  const channel = interaction.channel;
  if (![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) return interaction.reply({ content: 'This channel type cannot be unlocked with this command.', ephemeral: true });
  await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null }, { reason: interaction.options.getString('reason') || `Unlocked by ${interaction.user.tag}` });
  await interaction.reply({ content: '🔓 The @everyone send-message override has been removed.' });
}
