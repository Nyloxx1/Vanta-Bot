import { durationToMs, DURATION_UNIT_CHOICES } from '../lib/time-input.js';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import {
  createCommunityEvent,
  getCommunityEvents,
  getCommunityEvent,
  setCommunityEventMessage,
  joinCommunityEvent,
  leaveCommunityEvent,
  cancelCommunityEvent,
  recordCommunityEventAttendance,
} from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('event')
  .setDescription('Create events, collect RSVPs and track attendance.')
  .addSubcommand(s => s.setName('create').setDescription('Publish a community event with RSVP buttons.')
    .addStringOption(o => o.setName('name').setDescription('Event name').setRequired(true).setMinLength(3).setMaxLength(80))
    .addIntegerOption(o => o.setName('starts_in').setDescription('How long from now the event starts (max 180 days)').setRequired(true).setMinValue(1).setMaxValue(259200))
    .addStringOption(o => o.setName('starts_unit').setDescription('Time unit for starts_in').setRequired(true).addChoices(...DURATION_UNIT_CHOICES))
    .addStringOption(o => o.setName('description').setDescription('Event details').setMaxLength(1000))
    .addIntegerOption(o => o.setName('capacity').setDescription('Maximum attendees (0 = unlimited)').setMinValue(0).setMaxValue(500))
    .addIntegerOption(o => o.setName('reminder').setDescription('Reminder before start').addChoices({ name: 'None', value: 0 }, { name: '5 minutes', value: 5 }, { name: '15 minutes', value: 15 }, { name: '30 minutes', value: 30 }, { name: '1 hour', value: 60 }, { name: '24 hours', value: 1440 }))
    .addChannelOption(o => o.setName('channel').setDescription('Where to publish the event').addChannelTypes(ChannelType.GuildText)))
  .addSubcommand(s => s.setName('list').setDescription('List upcoming community events.'))
  .addSubcommand(s => s.setName('cancel').setDescription('Cancel an event you own (or moderate).').addStringOption(o => o.setName('id').setDescription('Event ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('attendance').setDescription('Record whether a registered member attended (Manage Events).')
    .addStringOption(o => o.setName('id').setDescription('Event ID').setRequired(true).setMaxLength(16))
    .addUserOption(o => o.setName('member').setDescription('Registered member').setRequired(true))
    .addBooleanOption(o => o.setName('attended').setDescription('Did they attend?').setRequired(true)));

function eventEmbed(event) {
  const capacity = event.capacity > 0 ? event.attendees.length + '/' + event.capacity : String(event.attendees.length);
  const attendance = event.attendees.length ? event.attendees.slice(0, 30).map(id => '<@' + id + '>').join(', ') : 'No one has RSVP’d yet.';
  const waitlist = event.waitlist.length ? event.waitlist.slice(0, 20).map(id => '<@' + id + '>').join(', ') : 'Nobody';
  return new EmbedBuilder()
    .setColor(event.status === 'cancelled' ? 0x747f8d : event.status === 'completed' ? 0x2d9d78 : 0x9b6dff)
    .setTitle((event.status === 'cancelled' ? '❌ ' : '📅 ') + event.name)
    .setDescription(event.description || 'No extra details provided.')
    .addFields(
      { name: 'When', value: '<t:' + Math.floor(event.startsAt / 1000) + ':F>\n<t:' + Math.floor(event.startsAt / 1000) + ':R>', inline: true },
      { name: 'Attendees', value: capacity, inline: true },
      { name: 'Status', value: event.status === 'scheduled' ? 'Open' : event.status === 'cancelled' ? 'Cancelled' : 'Completed', inline: true },
      { name: 'Going', value: attendance.slice(0, 1024), inline: false },
      { name: 'Waitlist', value: waitlist.slice(0, 1024), inline: false },
      { name: 'Event ID', value: '`' + event.id + '`', inline: true },
    )
    .setFooter({ text: 'VANTA Events • Join or leave using the buttons below' });
}

function eventComponents(event) {
  const active = event.status === 'scheduled';
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('vanta:event:join:' + event.id).setLabel('RSVP').setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(!active),
    new ButtonBuilder().setCustomId('vanta:event:leave:' + event.id).setLabel('Leave').setEmoji('↩️').setStyle(ButtonStyle.Secondary).setDisabled(!active),
  )];
}

export async function syncEventMessage(guild, event) {
  if (!event?.channelId || !event.messageId) return false;
  const channel = await guild.channels.fetch(event.channelId).catch(() => null);
  if (!channel?.isTextBased() || !channel.messages) return false;
  const message = await channel.messages.fetch(event.messageId).catch(() => null);
  if (!message) return false;
  await message.edit({ embeds: [eventEmbed(event)], components: eventComponents(event), allowedMentions: { parse: [] } }).catch(() => null);
  return true;
}

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Events are only available inside servers.', ephemeral: true });
  const sub = interaction.options.getSubcommand();

  if (sub === 'create') {
    const startsIn = interaction.options.getInteger('starts_in', true);
    const startsUnit = interaction.options.getString('starts_unit', true);
    const durationMs = durationToMs(startsIn, startsUnit, 180);
    const startsAt = durationMs ? Date.now() + durationMs : NaN;
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    if (!channel?.isTextBased() || !channel.messages) return interaction.reply({ content: 'Choose a text channel for the event post.', ephemeral: true });
    const botPermissions = channel.permissionsFor(interaction.guild.members.me);
    if (!botPermissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
      return interaction.reply({ content: 'I need View Channel, Send Messages and Embed Links in the event channel.', ephemeral: true });
    }
    if (!Number.isFinite(startsAt) || startsAt <= Date.now()) return interaction.reply({ content: 'Choose a valid start duration between 1 minute and 180 days.', ephemeral: true });
    let event;
    try {
      event = await createCommunityEvent({
        guildId: interaction.guildId,
        ownerId: interaction.user.id,
        channelId: channel.id,
        name: interaction.options.getString('name'),
        description: interaction.options.getString('description') || '',
        startsAt,
        capacity: interaction.options.getInteger('capacity') ?? 0,
        reminderMinutes: interaction.options.getInteger('reminder') ?? 15,
      });
    } catch (error) {
      return interaction.reply({ content: error.message || 'Those event details are invalid.', ephemeral: true });
    }
    await interaction.deferReply({ ephemeral: true });
    const message = await channel.send({ embeds: [eventEmbed(event)], components: eventComponents(event), allowedMentions: { parse: [] } }).catch(() => null);
    if (!message) {
      await cancelCommunityEvent(interaction.guildId, event.id, interaction.user.id);
      return interaction.editReply({ content: 'I could not publish the event. Check my permissions in that channel and try again.' });
    }
    await setCommunityEventMessage(interaction.guildId, event.id, message.id);
    return interaction.editReply({ content: '✅ **' + event.name + '** has been published in ' + channel + '.\n[Jump to event](' + message.url + ')\nEvent ID: `' + event.id + '`' });
  }

  if (sub === 'list') {
    const events = getCommunityEvents(interaction.guildId).slice(0, 10);
    if (!events.length) return interaction.reply({ content: 'There are no upcoming events. Create one with `/event create`.', ephemeral: true });
    const lines = events.map(event => '**' + event.name + '**\n<t:' + Math.floor(event.startsAt / 1000) + ':F> · ' + event.attendees.length + (event.capacity ? '/' + event.capacity : '') + ' attending · `' + event.id + '`');
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x9b6dff).setTitle('📅 Upcoming VANTA events').setDescription(lines.join('\n\n'))], ephemeral: true, allowedMentions: { parse: [] } });
  }

  const id = interaction.options.getString('id').trim().toUpperCase();
  const event = getCommunityEvent(interaction.guildId, id);
  if (!event) return interaction.reply({ content: 'I could not find that event in this server.', ephemeral: true });

  if (sub === 'attendance') {
    const allowed = interaction.memberPermissions?.has(PermissionFlagsBits.ManageEvents) || interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) || interaction.guild.ownerId === interaction.user.id;
    if (!allowed) return interaction.reply({ content: 'You need Manage Events or Manage Server to record attendance.', ephemeral: true });
    const member = interaction.options.getUser('member');
    const attended = interaction.options.getBoolean('attended');
    const result = await recordCommunityEventAttendance(interaction.guildId, id, member.id, attended);
    if (result.error === 'not-attendee') return interaction.reply({ content: 'That member is not registered for this event.', ephemeral: true });
    if (result.error) return interaction.reply({ content: 'That event could not be found or is no longer available.', ephemeral: true });
    await syncEventMessage(interaction.guild, result.event);
    return interaction.reply({ content: (attended ? '✅ Marked ' : '↩️ Marked ') + member + (attended ? ' as attended.' : ' as absent.'), ephemeral: true, allowedMentions: { users: [member.id] } });
  }

  const canModerate = interaction.memberPermissions?.has(PermissionFlagsBits.ManageEvents) || interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) || interaction.guild.ownerId === interaction.user.id;
  const result = await cancelCommunityEvent(interaction.guildId, id, interaction.user.id, Boolean(canModerate));
  if (result.error === 'not-owner') return interaction.reply({ content: 'Only the event host or a server manager can cancel this event.', ephemeral: true });
  if (result.error) return interaction.reply({ content: 'That event is already cancelled or completed.', ephemeral: true });
  await syncEventMessage(interaction.guild, result.event);
  return interaction.reply({ content: '❌ Event **' + event.name + '** has been cancelled.', ephemeral: true });
}

export async function handleComponent(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Event buttons only work inside a server.', ephemeral: true });
  const [, command, action, id] = interaction.customId.split(':');
  if (command !== 'event' || !['join', 'leave'].includes(action) || !id) return interaction.reply({ content: 'That event button is invalid.', ephemeral: true });
  const event = getCommunityEvent(interaction.guildId, id);
  if (!event || event.messageId !== interaction.message.id) return interaction.reply({ content: 'This event post is no longer available.', ephemeral: true });
  await interaction.deferReply({ ephemeral: true });
  const result = action === 'join'
    ? await joinCommunityEvent(interaction.guildId, id, interaction.user.id)
    : await leaveCommunityEvent(interaction.guildId, id, interaction.user.id);
  if (result.error === 'already-joined') return interaction.editReply({ content: 'You have already RSVP’d or are already on the waitlist.' });
  if (result.error === 'not-joined') return interaction.editReply({ content: 'You are not registered for this event.' });
  if (result.error === 'not-open') return interaction.editReply({ content: 'This event is no longer accepting RSVPs.' });
  if (result.error) return interaction.editReply({ content: 'That event could not be found.' });
  await syncEventMessage(interaction.guild, result.event);
  if (action === 'join') return interaction.editReply({ content: result.waitlisted ? '⏳ The event is full, so you have been added to the waitlist.' : '✅ You are on the attendee list for **' + result.event.name + '**.' });
  return interaction.editReply({ content: result.promoted ? 'You left the event. <@' + result.promoted + '> has been promoted from the waitlist.' : result.leftWaitlist ? 'You have been removed from the waitlist.' : 'You left **' + result.event.name + '**.', allowedMentions: { users: result.promoted ? [result.promoted] : [] } });
}
