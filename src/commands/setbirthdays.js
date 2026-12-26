import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { updateGuildSettings } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('setbirthdays')
  .setDescription('Choose where VANTA posts birthday announcements.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addChannelOption(option => option.setName('channel').setDescription('Birthday announcement channel').addChannelTypes(ChannelType.GuildText).setRequired(true));

export async function execute(interaction) {
  const channel = interaction.options.getChannel('channel');
  await updateGuildSettings(interaction.guildId, { birthdayChannelId: channel.id });
  await interaction.reply({ content: 'Birthday announcements will be posted in ' + channel + '.', ephemeral: true });
}
