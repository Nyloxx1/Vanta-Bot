import { SlashCommandBuilder, EmbedBuilder, ChannelType } from 'discord.js';

export const data = new SlashCommandBuilder()
  .setName('serverinfo')
  .setDescription('Show detailed information about this server.');

export async function execute(interaction) {
  const guild = interaction.guild;
  await interaction.deferReply({ ephemeral: true });
  const owner = await guild.fetchOwner().catch(() => null);
  const channels = guild.channels.cache;
  const count = (type) => channels.filter(channel => channel.type === type).size;
  const textChannels = channels.filter(channel => [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)).size;
  const voiceChannels = channels.filter(channel => [ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(channel.type)).size;
  const forumChannels = channels.filter(channel => [ChannelType.GuildForum, ChannelType.GuildMedia].includes(channel.type)).size;
  const cachedMembers = guild.members.cache;
  const cachedBots = cachedMembers.filter(member => member.user.bot).size;
  const cachedHumans = cachedMembers.size - cachedBots;
  const created = Math.floor(guild.createdTimestamp / 1000);
  const features = guild.features.length ? guild.features.slice(0, 12).map(feature => '`' + feature.toLowerCase().replaceAll('_', ' ') + '`').join(', ') : 'No special features listed';
  const embed = new EmbedBuilder()
    .setColor(0x9B6DFF)
    .setAuthor({ name: 'VANTA • Server overview' })
    .setTitle(guild.name)
    .setThumbnail(guild.iconURL({ size: 512 }))
    .setDescription(guild.description || 'No server description has been set.')
    .addFields(
      { name: '👑 Server owner', value: owner ? owner.user.tag + '\n' + owner.toString() : 'Unavailable', inline: true },
      { name: '🆔 Server ID', value: '`' + guild.id + '`', inline: true },
      { name: '📅 Created', value: '<t:' + created + ':F>\n<t:' + created + ':R>', inline: true },
      { name: '👥 Members', value: '**' + guild.memberCount.toLocaleString() + '** total\n' + cachedHumans.toLocaleString() + ' humans and ' + cachedBots.toLocaleString() + ' bots cached', inline: true },
      { name: '💬 Channels', value: '**' + channels.size + '** total\n' + textChannels + ' text • ' + voiceChannels + ' voice\n' + forumChannels + ' forum/media • ' + count(ChannelType.GuildCategory) + ' categories', inline: true },
      { name: '🎭 Roles & emojis', value: guild.roles.cache.size + ' roles\n' + guild.emojis.cache.size + ' emojis • ' + guild.stickers.cache.size + ' stickers', inline: true },
      { name: '🚀 Boost status', value: 'Level ' + guild.premiumTier + '\n' + guild.premiumSubscriptionCount + ' boosts', inline: true },
      { name: '🛡️ Verification', value: String(guild.verificationLevel).replaceAll('_', ' ').toLowerCase() + '\n' + 'Explicit filter: ' + String(guild.explicitContentFilter).replaceAll('_', ' ').toLowerCase(), inline: true },
      { name: '🌍 Locale', value: guild.preferredLocale || 'Not set', inline: true },
      { name: '✨ Server features', value: features }
    )
    .setFooter({ text: 'Some member breakdowns use the locally cached member list.' })
    .setTimestamp();
  if (guild.bannerURL()) embed.setImage(guild.bannerURL({ size: 1024 }));
  await interaction.editReply({ embeds: [embed] });
}
