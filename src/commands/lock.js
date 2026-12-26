import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
export const data = new SlashCommandBuilder().setName('lock').setDescription('Prevent members from sending messages here.').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(300));
export async function execute(interaction) {
  const channel = interaction.channel;
  if (![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) return interaction.reply({ content: 'This channel type cannot be locked with this command.', ephemeral: true });
  await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false }, { reason: interaction.options.getString('reason') || `Locked by ${interaction.user.tag}` });
  await interaction.reply({ content: '🔒 This channel is now locked for @everyone.' });
}
