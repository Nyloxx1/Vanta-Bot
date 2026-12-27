import { SlashCommandBuilder, ChannelType, PermissionFlagsBits } from 'discord.js';
export const data = new SlashCommandBuilder().setName('ticket-open-internal').setDescription('Internal ticket creation handler').addStringOption(o => o.setName('reason').setDescription('What do you need help with?').setMaxLength(300));
export async function execute(i) {
  const existing = i.guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.topic === 'vanta-ticket:' + i.user.id);
  if (existing) return i.reply({ content: 'You already have an open ticket: ' + existing, ephemeral: true });
  const channel = await i.guild.channels.create({
    name: 'ticket-' + i.user.username.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 16),
    type: ChannelType.GuildText,
    topic: 'vanta-ticket:' + i.user.id,
    permissionOverwrites: [
      { id: i.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: i.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      { id: i.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory] }
    ]
  });
  await channel.send({ content: '<@' + i.user.id + '> Your support ticket is open.\nReason: ' + (i.options.getString('reason') || 'Not provided') + '\nUse /ticket close when finished.', allowedMentions: { users: [i.user.id] } });
  await i.reply({ content: 'Your ticket is ready: ' + channel, ephemeral: true });
}
