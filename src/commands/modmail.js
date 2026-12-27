import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { getGuildSettings, updateGuildSettings, getOpenModmailThread, createModmailThread, getModmailThreadByChannel, closeModmailThread } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('modmail')
  .setDescription('Open and manage private member-to-staff conversations.')
  .addSubcommand(s => s.setName('setup').setDescription('Configure the staff role and optional category.')
    .addRoleOption(o => o.setName('staff_role').setDescription('Role allowed to view modmail conversations').setRequired(true))
    .addChannelOption(o => o.setName('category').setDescription('Optional category for private conversations').addChannelTypes(ChannelType.GuildCategory)))
  .addSubcommand(s => s.setName('open').setDescription('Open a private conversation with the moderation team.')
    .addStringOption(o => o.setName('reason').setDescription('Briefly explain what you need help with').setRequired(true).setMaxLength(500)))
  .addSubcommand(s => s.setName('close').setDescription('Close the current modmail conversation.'));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Use modmail inside the server where you need help.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  const settings = getGuildSettings(interaction.guildId);

  if (sub === 'setup') {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ content: 'You need Manage Server to configure modmail.', ephemeral: true });
    }
    const role = interaction.options.getRole('staff_role');
    if (role.id === interaction.guildId) return interaction.reply({ content: 'The @everyone role cannot be used as the modmail staff role.', ephemeral: true });
    const category = interaction.options.getChannel('category');
    await updateGuildSettings(interaction.guildId, {
      modmailStaffRoleId: role.id,
      modmailCategoryId: category?.id ?? null
    });
    return interaction.reply({ content: 'Modmail is configured. Staff role: ' + role + (category ? '\nCategory: ' + category.name : '\nNo category selected.'), ephemeral: true });
  }

  if (sub === 'open') {
    if (!settings.modmailStaffRoleId) return interaction.reply({ content: 'Modmail has not been configured. Ask an administrator to run /modmail setup first.', ephemeral: true });
    const staffRole = await interaction.guild.roles.fetch(settings.modmailStaffRoleId).catch(() => null);
    if (!staffRole) return interaction.reply({ content: 'The configured modmail staff role no longer exists. Ask an administrator to run /modmail setup again.', ephemeral: true });
    const reason = interaction.options.getString('reason').trim();
    const existing = getOpenModmailThread(interaction.guildId, interaction.user.id);
    if (existing) {
      const channel = await interaction.guild.channels.fetch(existing.channelId).catch(() => null);
      if (channel) return interaction.reply({ content: 'You already have an open conversation: ' + channel, ephemeral: true });
      await closeModmailThread(interaction.guildId, existing.channelId, interaction.client.user.id);
    }
    const category = settings.modmailCategoryId ? await interaction.guild.channels.fetch(settings.modmailCategoryId).catch(() => null) : null;
    const botMember = interaction.guild.members.me;
    if (!botMember?.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return interaction.reply({ content: 'VANTA needs Manage Channels to create a private modmail conversation.', ephemeral: true });
    }
    const slug = interaction.user.username.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 18) || 'member';
    const channel = await interaction.guild.channels.create({
      name: ('modmail-' + slug).slice(0, 90),
      type: ChannelType.GuildText,
      parent: category?.type === ChannelType.GuildCategory ? category.id : null,
      topic: 'vanta-modmail:' + interaction.guildId + ':' + interaction.user.id,
      permissionOverwrites: [
        { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
        { id: staffRole.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
        { id: botMember.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory] }
      ],
      reason: 'VANTA modmail conversation opened by ' + interaction.user.tag
    });
    let saved;
    try {
      saved = await createModmailThread({ guildId: interaction.guildId, channelId: channel.id, userId: interaction.user.id, reason });
    } catch (error) {
      await channel.delete('Could not persist VANTA modmail conversation').catch(() => null);
      throw error;
    }
    if (saved.error) {
      await channel.delete('Duplicate modmail conversation').catch(() => null);
      const current = await interaction.guild.channels.fetch(saved.thread.channelId).catch(() => null);
      return interaction.reply({ content: current ? 'You already have an open conversation: ' + current : 'A conversation is already being opened. Please try again in a moment.', ephemeral: true });
    }
    await channel.send({
      content: '✉️ **Modmail conversation opened**\nMember: <@' + interaction.user.id + '>\nStaff: ' + staffRole + '\nReference: **' + saved.thread.id + '**\nReason: ' + reason + '\n\nPlease keep replies in this private channel. Staff and the member can both respond here. Use /modmail close when the conversation is finished.',
      allowedMentions: { users: [interaction.user.id], roles: [staffRole.id] }
    });
    return interaction.reply({ content: 'Your private conversation is ready: ' + channel, ephemeral: true });
  }

  const thread = getModmailThreadByChannel(interaction.guildId, interaction.channelId);
  if (!thread || thread.status !== 'open') return interaction.reply({ content: 'This channel is not an open VANTA modmail conversation.', ephemeral: true });
  const actorMember = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  const isStaff = interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels)
    || Boolean(settings.modmailStaffRoleId && actorMember?.roles?.cache?.has(settings.modmailStaffRoleId));
  if (interaction.user.id !== thread.userId && !isStaff) {
    return interaction.reply({ content: 'Only the member who opened this conversation or the configured staff team can close it.', ephemeral: true });
  }
  await closeModmailThread(interaction.guildId, interaction.channelId, interaction.user.id);
  const accessRevoked = await interaction.channel.permissionOverwrites.edit(thread.userId, { ViewChannel: false, SendMessages: false }).then(() => true).catch(() => false);
  await interaction.channel.setTopic('vanta-modmail-closed:' + interaction.guildId + ':' + thread.userId).catch(() => null);
  await interaction.reply({ content: accessRevoked
    ? '🔒 This modmail conversation is closed. The member can no longer view it; staff can still access the transcript.'
    : 'The conversation was marked closed, but I could not revoke the member\'s channel access. Staff should check this channel\'s permissions manually.' });
}
