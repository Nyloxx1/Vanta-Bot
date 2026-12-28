import { Client, Collection, Events, GatewayIntentBits, Partials, AuditLogEvent, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } from 'discord.js';
import { readdir } from 'node:fs/promises';
import { config } from './config.js';
import { matchesBlockedWord } from './lib/automod.js';
import { hasBypassRole } from './lib/moderation-insights.js';
import { isYoungAccount } from './lib/channel-tools.js';
import { isThreatMonitorEnabledFor, formatThreatAlert } from './lib/threat-monitor.js';
import { logger } from './logger.js';
import { loadStore, getGuildSettings, addCase, addXp, getDueReminders, removeReminder, getGiveaways, endGiveaway, getBirthdaysToday, hasBirthdayAnnounced, markBirthdayAnnounced, updateGuildSettings, isGuildModuleEnabled, getStarboardEntry, saveStarboardEntry, removeStarboardEntry, recordQuestProgress, getDueCommunityEventReminders, markCommunityEventReminderSent, completeCommunityEvents, getEnabledAutomationWorkflows, getDueAutomationWorkflows, beginAutomationRun, finishAutomationRun, getInviteTrackingSettings, recordInviteJoin, recordMemberMilestoneJoin, getDueMemberAnniversaries, markMemberAnniversaryAnnounced, removeMemberMilestoneMember, getCustomCommand } from './lib/store.js';
import { matchesAutomationTrigger } from './lib/automation-system.js';
import { normalizeInviteSnapshot, detectUsedInvite } from './lib/invite-tracking.js';
import { recordGuildActivity, purgeExpiredGuildAnalytics } from './lib/store.js';
import { getModuleForCommand, getModule, isAlwaysEnabled } from './core/module-registry/registry.js';
import { GROUPED_COMMAND_NAMES } from './lib/command-groups.js';
import { checkCommandPermission, enforcePublicResponseChannels } from './lib/command-permissions.js';
import { renderCustomCommand } from './lib/custom-commands.js';

const client = new Client({ intents: [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildMembers,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.MessageContent,
  GatewayIntentBits.GuildVoiceStates,
  GatewayIntentBits.GuildModeration,
  GatewayIntentBits.GuildInvites,
  GatewayIntentBits.GuildMessageReactions,
], partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User] });
client.commands = new Collection();
client.inviteCache = new Map();
client.commandHandlers = new Collection();
const recentMessages = new Map();
const xpCooldown = new Map();
const verificationChallenges = new Map();
const joinBursts = new Map();
const raidAlertCooldown = new Map();
const antiNukeEvents = new Map();
const antiNukeAlertCooldown = new Map();
const threatAlertCooldown = new Map();

function isModuleEnabled(guildId, moduleId) {
  return isGuildModuleEnabled(guildId, moduleId, getModule(moduleId)?.defaultEnabled ?? true);
}

async function loadCommands() {
  const files = (await readdir(new URL('./commands/', import.meta.url))).filter((file) => file.endsWith('.js'));
  for (const file of files) {
    try {
      const command = await import(new URL(`./commands/${file}`, import.meta.url));
      if (!command.data?.name || typeof command.execute !== 'function') {
        logger.warn('Skipping invalid command module', { file });
        continue;
      }
      if (command.internalHandlers) {
        for (const [name, handler] of Object.entries(command.internalHandlers)) client.commandHandlers.set(name, handler);
      }
      client.commandHandlers.set(command.data.name, command);
      if (!command.isCommandGroup && GROUPED_COMMAND_NAMES.has(command.data.name)) continue;
      if (client.commands.has(command.data.name)) {
        logger.warn('Skipping duplicate command name', { file, name: command.data.name });
        continue;
      }
      client.commands.set(command.data.name, command);
      logger.info('Loaded command', { name: command.data.name });
    } catch (error) {
      logger.error('Could not load command module; continuing with other commands', {
        file,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
function commandSimilarity(a,b) {
  const row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){let prev=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const old=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=old;}}
  return 1-row[b.length]/Math.max(a.length,b.length,1);
}
async function sendLog(guild, payload) {
  const channelId = getGuildSettings(guild.id).logChannelId;
  if (!channelId) return;
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (channel?.isTextBased()) await channel.send(payload).catch((error) => logger.warn('Could not send log', { error: error.message }));
}

async function runAutomationWorkflow(workflow, client, sourceKey, trigger, context = {}) {
  const run = await beginAutomationRun(workflow.guildId, workflow.id, sourceKey, trigger);
  if (!run) return;
  try {
    const guild = client.guilds.cache.get(workflow.guildId)
      || await client.guilds.fetch(workflow.guildId).catch(() => null);
    if (!guild) throw new Error('The workflow server is unavailable.');
    const botMember = guild.members.me || await guild.members.fetchMe().catch(() => null);
    if (!botMember) throw new Error('VANTA could not verify its server permissions.');

    if (workflow.actionType === 'assign_role') {
      if (trigger !== 'member_join' || !context.memberId) throw new Error('Role assignment requires a member-join event.');
      const role = await guild.roles.fetch(workflow.roleId).catch(() => null);
      if (!role || role.id === guild.id || role.managed || !botMember.permissions.has('ManageRoles') || role.position >= botMember.roles.highest.position) {
        throw new Error('The configured role is unavailable or no longer assignable.');
      }
      const member = await guild.members.fetch(context.memberId).catch(() => null);
      if (!member) throw new Error('The joining member is no longer in the server.');
      if (!member.roles.cache.has(role.id)) await member.roles.add(role, 'VANTA approved member-join automation ' + workflow.id);
    } else if (workflow.actionType === 'send_message') {
      const channel = await guild.channels.fetch(workflow.channelId).catch(() => null);
      if (!channel?.isTextBased() || channel.guildId !== workflow.guildId) throw new Error('The configured channel is unavailable.');
      if (!channel.permissionsFor(botMember)?.has(['ViewChannel', 'SendMessages'])) throw new Error('VANTA no longer has permission to send messages in the configured channel.');
      await channel.send({ content: workflow.message, allowedMentions: { parse: [] } });
    } else {
      throw new Error('The workflow action is not supported.');
    }
    await finishAutomationRun(workflow.guildId, workflow.id, run.id, 'success');
  } catch (error) {
    await finishAutomationRun(workflow.guildId, workflow.id, run.id, 'failed', error instanceof Error ? error.message : String(error));
    logger.warn('Automation workflow execution failed', {
      guildId: workflow.guildId,
      workflowId: workflow.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

client.once(Events.ClientReady, (readyClient) => {
  logger.info('VANTA is online', { tag: readyClient.user.tag, guilds: readyClient.guilds.cache.size, commands: client.commands.size });
});

client.once(Events.ClientReady, async (readyClient) => {
  for (const guild of readyClient.guilds.cache.values()) {
    if (!getInviteTrackingSettings(guild.id).enabled) continue;
    const bot = guild.members.me ?? await guild.members.fetchMe().catch(() => null);
    if (!bot?.permissions.has('ManageGuild')) continue;
    const invites = await guild.invites.fetch().catch(() => null);
    if (invites) client.inviteCache.set(guild.id, normalizeInviteSnapshot(invites));
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if ((interaction.isButton() || interaction.isAnySelectMenu() || interaction.isModalSubmit()) && interaction.customId.startsWith('vanta:')) {
    const commandName = interaction.customId.split(':')[1];
    const componentCommand = client.commandHandlers.get(commandName) || client.commands.get(commandName);
    const moduleId = getModuleForCommand(commandName);
    if (!moduleId) return interaction.reply({ content: 'This VANTA interaction is not registered to a module. Please run the related command again.', ephemeral: true });
    if (interaction.guildId && !isAlwaysEnabled(moduleId) && !isModuleEnabled(interaction.guildId, moduleId)) {
      return interaction.reply({ content: 'This VANTA module is disabled in this server. Ask a server administrator to enable it with /modules.', ephemeral: true });
    }
    enforcePublicResponseChannels(interaction, getGuildSettings(interaction.guildId).commandPermissions);
    const handler = interaction.isModalSubmit() ? componentCommand?.handleModalSubmit : componentCommand?.handleComponent;
    if (handler) {
      try {
        await handler(interaction, client);
      } catch (error) {
        logger.error('Component interaction failed', { command: commandName, error: error instanceof Error ? error.message : String(error) });
        const response = { content: 'That interaction could not be completed. Please run the command again.', ephemeral: true };
        if (interaction.replied || interaction.deferred) await interaction.followUp(response);
        else await interaction.reply(response);
      }
    }
    return;
  }
  if (interaction.isButton() && interaction.customId === 'vanta_verify') {
    if (!interaction.guild) return interaction.reply({ content: 'Verification only works inside a server.', ephemeral: true });
    if (!isModuleEnabled(interaction.guildId, 'server-management')) return interaction.reply({ content: 'Server-management features are disabled in this server.', ephemeral: true });
    const settings = getGuildSettings(interaction.guildId);
    if (!settings.verificationRoleId) return interaction.reply({ content: 'Verification is not configured yet. Ask a server administrator.', ephemeral: true });
    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member) return interaction.reply({ content: 'I could not find your server membership. Please try again.', ephemeral: true });
    const role = await interaction.guild.roles.fetch(settings.verificationRoleId).catch(() => null);
    if (!role) return interaction.reply({ content: 'The verification role no longer exists. Ask an administrator to set verification up again.', ephemeral: true });
    if (member.roles.cache.has(role.id)) return interaction.reply({ content: 'You are already verified!', ephemeral: true });
    if (role.position >= interaction.guild.members.me.roles.highest.position) return interaction.reply({ content: 'I cannot assign that role because it is above or equal to my highest role. Ask an administrator to move my role higher.', ephemeral: true });
    const a = 2 + Math.floor(Math.random() * 18), b = 2 + Math.floor(Math.random() * 18);
    const key = interaction.guildId + ':' + interaction.user.id;
    verificationChallenges.set(key, { answer: String(a + b), expiresAt: Date.now() + 120000 });
    const modal = new ModalBuilder().setCustomId('vanta_verify_captcha').setTitle('VANTA verification');
    const answer = new TextInputBuilder().setCustomId('answer').setLabel('What is ' + a + ' + ' + b + '?').setStyle(TextInputStyle.Short).setPlaceholder('Enter the number').setRequired(true).setMaxLength(3);
    modal.addComponents(new ActionRowBuilder().addComponents(answer));
    return interaction.showModal(modal);
  }
  if (interaction.isModalSubmit() && interaction.customId === 'vanta_verify_captcha') {
    if (!interaction.guild) return interaction.reply({ content: 'Verification only works inside a server.', ephemeral: true });
    if (!isModuleEnabled(interaction.guildId, 'server-management')) return interaction.reply({ content: 'Server-management features are disabled in this server.', ephemeral: true });
    const key = interaction.guildId + ':' + interaction.user.id;
    const challenge = verificationChallenges.get(key);
    verificationChallenges.delete(key);
    if (!challenge || challenge.expiresAt < Date.now()) return interaction.reply({ content: 'That verification challenge expired. Press **Verify me** to try again.', ephemeral: true });
    if (interaction.fields.getTextInputValue('answer').trim() !== challenge.answer) return interaction.reply({ content: '❌ Incorrect answer. Press **Verify me** to get a new challenge.', ephemeral: true });
    const settings = getGuildSettings(interaction.guildId);
    const role = settings.verificationRoleId ? await interaction.guild.roles.fetch(settings.verificationRoleId).catch(() => null) : null;
    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!role || !member) return interaction.reply({ content: 'I could not find the configured role or your membership. Please contact a moderator.', ephemeral: true });
    if (member.roles.cache.has(role.id)) return interaction.reply({ content: 'You are already verified!', ephemeral: true });
    if (role.position >= interaction.guild.members.me.roles.highest.position) return interaction.reply({ content: 'I cannot assign the role. Ask an administrator to move my role above it.', ephemeral: true });
    try {
      await member.roles.add(role, 'Passed VANTA arithmetic verification');
      if (settings.unverifiedRoleId && member.roles.cache.has(settings.unverifiedRoleId)) {
        await member.roles.remove(settings.unverifiedRoleId, 'Member passed VANTA verification').catch(error => logger.warn('Could not remove Not Verified role after successful verification', { guildId: interaction.guildId, userId: interaction.user.id, error: error.message }));
      }
      await interaction.reply({ content: '✅ Verification passed! You have been given **' + role.name + '**. If your access does not update, please contact a moderator.', ephemeral: true });
    } catch (error) {
      logger.warn('Verification role assignment failed', { guildId: interaction.guildId, userId: interaction.user.id, error: error.message });
      await interaction.reply({ content: 'I could not give you the verification role. Check my **Manage Roles** permission and role position.', ephemeral: true });
    }
    return;
  }
  if (interaction.isAutocomplete()) {
    const command = client.commands.get(interaction.commandName);
    if (command?.autocomplete) { try { await command.autocomplete(interaction, client); } catch (error) { logger.warn('Autocomplete failed', { command: interaction.commandName, error: error.message }); } }
    return;
  }
  if (!interaction.isChatInputCommand()) return;
  const command = client.commands.get(interaction.commandName);
  if (!command) return interaction.reply({ content: 'That command is not available yet.', ephemeral: true });
  const moduleId = getModuleForCommand(interaction.commandName);
  if (!moduleId) return interaction.reply({ content: 'This command is not assigned to a VANTA module yet.', ephemeral: true });
  if (interaction.guildId && !isAlwaysEnabled(moduleId) && !isModuleEnabled(interaction.guildId, moduleId)) {
    return interaction.reply({ content: 'This VANTA module is disabled in this server. Ask a server administrator to enable it with /modules.', ephemeral: true });
  }
  const permissionResult = checkCommandPermission(interaction, getGuildSettings(interaction.guildId).commandPermissions);
  if (!permissionResult.allowed) return interaction.reply({ content: '⛔ ' + permissionResult.reason, ephemeral: true });
  enforcePublicResponseChannels(interaction, getGuildSettings(interaction.guildId).commandPermissions);
  try {
    await command.execute(interaction, client);
  } catch (error) {
    logger.error('Command execution failed', { command: interaction.commandName, error: error instanceof Error ? error.message : String(error) });
    const response = { content: 'Something went wrong while running that command.', ephemeral: true };
    if (interaction.replied || interaction.deferred) await interaction.followUp(response);
    else await interaction.reply(response);
  }
});

client.on(Events.MessageCreate, async (message) => {
  if (!message.guild || message.author.bot || !message.member) return;
  const customInput = message.content.trim().match(/^!([a-z][a-z0-9_-]{1,23})$/i);
  if (customInput) {
    const customCommand = getCustomCommand(message.guild.id, customInput[1]);
    if (customCommand) {
      const response = renderCustomCommand(customCommand.response, {
        user: '<@' + message.author.id + '>',
        username: message.member.displayName || message.author.username,
        server: message.guild.name,
        channel: '<#' + message.channel.id + '>',
        member_count: String(message.guild.memberCount),
      });
      await message.reply({ content: response, allowedMentions: { parse: [] } }).catch(error => logger.warn('Custom command response failed', { guildId: message.guild.id, command: customCommand.name, error: error.message }));
      return;
    }
  }
  const typoInput = message.content.trim().match(/^!([a-z0-9_-]{2,32})$/i);
  if (typoInput) {
    const typed = typoInput[1].toLowerCase();
    if (!client.commands.has(typed)) {
      const suggestions = [...client.commands.keys()].map(name => ({ name, score: commandSimilarity(typed, name) })).filter(x => x.score >= 0.45).sort((a,b) => b.score-a.score).slice(0,3);
      if (suggestions.length) await message.reply({ content: '🔎 I could not find **/'+typed+'**. Did you mean '+suggestions.map(x => '**/'+x.name+'**').join(', ')+'? Use `/vanta` to search commands.', allowedMentions: { repliedUser: false } }).catch(() => null);
    }
  }
  const guildSettings = getGuildSettings(message.guild.id);
  const settings = guildSettings.automod;
  const canBypassAutomod = message.member.permissions.has('ManageMessages') || message.member.permissions.has('Administrator');
  const massMention = guildSettings.massMentionProtection;
  if (isModuleEnabled(message.guild.id, 'security') && massMention.enabled && !canBypassAutomod) {
    const hasEveryone = message.mentions.everyone && /@everyone\b/i.test(message.content);
    const hasHere = message.mentions.everyone && /@here\b/i.test(message.content);
    const userMentionCount = [...message.content.matchAll(/<@!?(\d+)>/g)].filter(match => message.mentions.users.has(match[1])).length;
    const roleMentionCount = [...message.content.matchAll(/<@&(\d+)>/g)].filter(match => message.mentions.roles.has(match[1])).length;
    const mentionCount = userMentionCount + roleMentionCount + (message.mentions.everyone ? 1 : 0);
    let massMentionReason = null;
    if (massMention.blockEveryone && hasEveryone) massMentionReason = '@everyone mention';
    else if (massMention.blockHere && hasHere) massMentionReason = '@here mention';
    else if (mentionCount > massMention.maxMentions) massMentionReason = 'Mass mention (' + mentionCount + ' combined mentions)';
    if (massMentionReason) {
      const deleted = await message.delete().then(() => true).catch(() => false);
      const reason = massMentionReason + (deleted ? '' : ' (VANTA could not delete the message)');
      await addCase({ type: 'MASS_MENTION', guildId: message.guild.id, userId: message.author.id, moderatorId: client.user.id, reason, createdAt: new Date().toISOString() });
      await sendLog(message.guild, { content: '🚨 **Mass-mention protection**\nMember: <@' + message.author.id + '>\nReason: ' + reason + '\nChannel: <#' + message.channel.id + '>' });
      return;
    }
  }
  if (settings.enabled && isModuleEnabled(message.guild.id, 'security') && !canBypassAutomod) {
    const content = message.content.toLowerCase();
    let reason = null;
    if (settings.blockInvites && /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+/i.test(message.content)) reason = 'Discord invite link';
    if (!reason && message.mentions.users.size > settings.maxMentions) reason = 'Mention spam';
    if (!reason && settings.blockedWords.some((word) => matchesBlockedWord(content, word))) reason = 'Filtered word';
    const key = `${message.guild.id}:${message.author.id}`;
    const now = Date.now();
    const previous = (recentMessages.get(key) || []).filter((time) => now - time < settings.windowSeconds * 1000);
    previous.push(now);
    recentMessages.set(key, previous);
    if (!reason && previous.length > settings.maxMessages) reason = 'Message spam';
    if (recentMessages.size > 10000) {
      for (const [entry, times] of recentMessages) if (!times.length || now - times[times.length - 1] > 60000) recentMessages.delete(entry);
    }
    if (reason) {
      await message.delete().catch(() => null);
      await addCase({ type: 'AUTOMOD', guildId: message.guild.id, userId: message.author.id, moderatorId: client.user.id, reason, createdAt: new Date().toISOString() });
      await sendLog(message.guild, { content: `🛡️ **Automod action**\nMember: <@${message.author.id}>\nReason: ${reason}\nChannel: <#${message.channel.id}>` });
      return;
    }
  }
  if (isModuleEnabled(message.guild.id, 'analytics')) recordGuildActivity(message.guild.id, 'message');
  if (isModuleEnabled(message.guild.id, 'economy') && message.content.trim().length > 0) await recordQuestProgress(message.guild.id, message.author.id, 'message');
  if (!isModuleEnabled(message.guild.id, 'progression')) return;
  const xpKey = message.guild.id + ':' + message.author.id;
  const leveling = guildSettings.leveling || { minXp: 15, maxXp: 25, cooldownSeconds: 60, rewards: [] };
  const lastXp = xpCooldown.get(xpKey) || 0;
  if (Date.now() - lastXp >= leveling.cooldownSeconds * 1000) {
    xpCooldown.set(xpKey, Date.now());
    const amount = leveling.minXp + Math.floor(Math.random() * (leveling.maxXp - leveling.minXp + 1));
    const result = await addXp(message.guild.id, message.author.id, amount);
    if (result.gained) {
      const reward = (leveling.rewards || []).find(x => x.level === result.level);
      if (reward) {
        const role = await message.guild.roles.fetch(reward.roleId).catch(() => null);
        const botMember = message.guild.members.me;
        if (role && botMember?.permissions.has('ManageRoles') && role.position < botMember.roles.highest.position) {
          await message.member.roles.add(role, 'VANTA level reward').catch(error => logger.warn('Could not assign level reward', { guildId: message.guild.id, userId: message.author.id, error: error.message }));
        }
      }
      await message.channel.send('🎉 <@' + message.author.id + '> reached **level ' + result.level + '**!').catch(() => null);
    }
  }
  if (xpCooldown.size > 20000) {
    const now = Date.now();
    for (const [entry, timestamp] of xpCooldown) if (now - timestamp > 3600000) xpCooldown.delete(entry);
  }
});

const destructiveAuditActions = new Set([
  AuditLogEvent.ChannelDelete,
  AuditLogEvent.RoleDelete,
  AuditLogEvent.MemberBanAdd,
  AuditLogEvent.MemberKick,
  AuditLogEvent.MemberPrune,
  AuditLogEvent.WebhookCreate,
  AuditLogEvent.IntegrationDelete,
  AuditLogEvent.BotAdd,
  AuditLogEvent.EmojiDelete,
  AuditLogEvent.StickerDelete,
]);

client.on(Events.GuildAuditLogEntryCreate, async (entry, guild) => {
  if (!guild || !isModuleEnabled(guild.id, 'security')) return;
  const guildSettings = getGuildSettings(guild.id);
  const actorId = entry.executorId;
  if (!actorId || actorId === client.user.id) return;

  // Resolve roles only when a bypass list is configured. If Discord cannot
  // resolve the actor, use an empty role list so bypasses fail closed.
  const configuredBypasses = [
    ...(guildSettings.antiNuke.bypassRoleIds || []),
    ...(guildSettings.threatMonitor.bypassRoleIds || []),
  ];
  const actor = configuredBypasses.length
    ? await guild.members.fetch(actorId).catch(() => null)
    : null;
  const actorRoleIds = actor ? [...actor.roles.cache.keys()] : [];

  const actionName = Object.entries(AuditLogEvent).find(([name, value]) => typeof value === 'number' && value === entry.action)?.[0] || String(entry.action);
  if (isThreatMonitorEnabledFor(guildSettings.threatMonitor, entry.action, actorRoleIds)) {
    const threatKey = guild.id + ':' + actorId + ':' + entry.action;
    const now = Date.now();
    const lastAlert = threatAlertCooldown.get(threatKey) || 0;
    if (now - lastAlert >= 60000) {
      threatAlertCooldown.set(threatKey, now);
      if (threatAlertCooldown.size > 5000) {
        for (const [key, timestamp] of threatAlertCooldown) if (now - timestamp > 600000) threatAlertCooldown.delete(key);
      }
      await sendLog(guild, {
        content: formatThreatAlert(entry, actionName),
        allowedMentions: { parse: [] }
      });
    }
  }

  const settings = guildSettings.antiNuke;
  if (!settings.enabled || !settings.alertOnly || !destructiveAuditActions.has(entry.action) || hasBypassRole(settings.bypassRoleIds, actorRoleIds)) return;

  const now = Date.now();
  const key = guild.id + ':' + actorId;
  const recent = (antiNukeEvents.get(key) || []).filter(timestamp => now - timestamp < settings.windowSeconds * 1000);
  recent.push(now);
  antiNukeEvents.set(key, recent);
  if (antiNukeEvents.size > 5000) {
    for (const [storedKey, timestamps] of antiNukeEvents) {
      if (!timestamps.length || now - timestamps[timestamps.length - 1] > 120000) antiNukeEvents.delete(storedKey);
    }
  }
  if (recent.length < settings.threshold || now - (antiNukeAlertCooldown.get(key) || 0) < 300000) return;

  antiNukeAlertCooldown.set(key, now);
  antiNukeEvents.set(key, []);
  await sendLog(guild, {
    content: '🚨 **Anti-nuke security alert**\nActor: <@' + actorId + '>\nDetected: **' + recent.length + '** destructive audit-log actions within **' + settings.windowSeconds + ' seconds**.\nLatest action: **' + actionName + '**\nVANTA is in alert-only mode: no automatic punishment or server changes were performed.',
    allowedMentions: { parse: [] }
  });
});

client.on(Events.GuildMemberAdd, async (member) => {
  const inviteSettings = getInviteTrackingSettings(member.guild.id);
  if (inviteSettings.enabled) {
    let attribution = { status: 'unknown', invite: null };
    try {
      const invites = await member.guild.invites.fetch();
      const currentSnapshot = normalizeInviteSnapshot(invites);
      const previousSnapshot = client.inviteCache.get(member.guild.id);
      if (previousSnapshot) attribution = detectUsedInvite(previousSnapshot, currentSnapshot);
      client.inviteCache.set(member.guild.id, currentSnapshot);
    } catch (error) {
      logger.warn('Could not inspect invite usage for joining member', { guildId: member.guild.id, userId: member.id, error: error.message });
    }
    const result = await recordInviteJoin({
      guildId: member.guild.id,
      memberId: member.id,
      inviterId: attribution.status === 'matched' ? attribution.invite?.inviterId : null,
      code: attribution.status === 'matched' ? attribution.invite?.code : null,
      ambiguous: attribution.status === 'ambiguous',
    });
    if (!result.duplicate) {
      const channel = inviteSettings.logChannelId ? await member.guild.channels.fetch(inviteSettings.logChannelId).catch(() => null) : null;
      if (channel?.isTextBased()) {
        const detail = result.attribution.inviterId
          ? 'Invited by <@' + result.attribution.inviterId + '> (code ' + result.attribution.code + ').'
          : attribution.status === 'ambiguous'
            ? 'Invite could not be attributed because multiple invite counters changed.'
            : 'Invite could not be confidently attributed; no inviter was credited.';
        await channel.send({ content: '📨 **Invite tracking**\nMember: <@' + member.id + '>\n' + detail, allowedMentions: { parse: [] } })
          .catch(error => logger.warn('Could not send invite attribution log', { guildId: member.guild.id, error: error.message }));
      }
    }
  }
  if (isModuleEnabled(member.guild.id, 'analytics')) recordGuildActivity(member.guild.id, 'join');
  const milestoneSettings = getGuildSettings(member.guild.id);
  if (isModuleEnabled(member.guild.id, 'community') && milestoneSettings.memberMilestonesChannelId) {
    await recordMemberMilestoneJoin(member.guild.id, member.id, member.joinedAt || new Date());
  }
  const settings = getGuildSettings(member.guild.id);
  const raid = settings.raidProtection || { enabled: true, threshold: 8, windowSeconds: 20, minimumAccountAgeHours: 24 };
  const now = Date.now();
  const joins = (joinBursts.get(member.guild.id) || []).filter(t => now - t < raid.windowSeconds * 1000);
  joins.push(now);
  joinBursts.set(member.guild.id, joins);
  const young = isYoungAccount(member.user.createdTimestamp, now, raid.minimumAccountAgeHours);
  if (isModuleEnabled(member.guild.id, 'security') && raid.enabled && (joins.length >= raid.threshold || young) && now - (raidAlertCooldown.get(member.guild.id) || 0) > 300000) {
    raidAlertCooldown.set(member.guild.id, now);
    await sendLog(member.guild, { content: '🚨 **Raid protection alert**\n' + (joins.length >= raid.threshold ? joins.length + ' members joined within ' + raid.windowSeconds + ' seconds. ' : '') + (young ? 'New account detected: <@' + member.id + '> (account younger than ' + raid.minimumAccountAgeHours + ' hours).' : '') + '\nVANTA alerts staff but does not automatically punish members.' });
  }
  if (isModuleEnabled(member.guild.id, 'server-management') && settings.autoroleRoleId) {
    const role = await member.guild.roles.fetch(settings.autoroleRoleId).catch(() => null);
    const botMember = member.guild.members.me;
    if (role && botMember?.permissions.has('ManageRoles') && role.position < botMember.roles.highest.position) {
      await member.roles.add(role, 'VANTA automatic member role').catch(error => logger.warn('Could not assign automatic member role', { guildId: member.guild.id, userId: member.id, error: error.message }));
    }
  }
  if (isModuleEnabled(member.guild.id, 'server-management') && settings.unverifiedRoleId) {
    const unverifiedRole = await member.guild.roles.fetch(settings.unverifiedRoleId).catch(() => null);
    const botMember = member.guild.members.me;
    if (unverifiedRole && botMember?.permissions.has('ManageRoles') && unverifiedRole.position < botMember.roles.highest.position) await member.roles.add(unverifiedRole, 'New member requires VANTA verification').catch(error => logger.warn('Could not assign Not Verified role', { guildId: member.guild.id, userId: member.id, error: error.message }));
  }
  if (isModuleEnabled(member.guild.id, 'server-management') && settings.welcomeChannelId) {
    const channel = await member.guild.channels.fetch(settings.welcomeChannelId).catch(() => null);
    if (channel?.isTextBased()) {
      const text = settings.welcomeMessage.replaceAll('{user}', `<@${member.id}>`).replaceAll('{server}', member.guild.name).replaceAll('{count}', String(member.guild.memberCount));
      await channel.send({ content: text }).catch(() => null);
    }
  }
  await sendLog(member.guild, { content: `📥 **Member joined**: ${member.user.tag} (${member.id})` });
});


async function syncStarboardReaction(reaction, user) {
  if (!reaction?.message?.guild || user?.bot) return;
  try {
    if (reaction.partial) await reaction.fetch();
    const message = reaction.message.partial ? await reaction.message.fetch() : reaction.message;
    if (!message.guild || message.author?.bot) return;

    const settings = getGuildSettings(message.guild.id);
    if (!isModuleEnabled(message.guild.id, 'community') || !settings.starboardChannelId) return;
    if ((settings.starboardExcludedChannelIds || []).includes(message.channelId)) {
      const excludedEntry = getStarboardEntry(message.guild.id, message.id);
      if (excludedEntry) {
        const oldDestination = await message.guild.channels.fetch(excludedEntry.starboardChannelId).catch(() => null);
        const oldPost = oldDestination?.isTextBased() ? await oldDestination.messages.fetch(excludedEntry.starboardMessageId).catch(() => null) : null;
        if (oldPost) await oldPost.delete().catch(() => null);
        await removeStarboardEntry(message.guild.id, message.id);
      }
      return;
    }
    if ((reaction.emoji.name || '') !== (settings.starboardEmoji || '⭐')) return;

    const count = reaction.count ?? 0;
    const threshold = Math.max(2, Math.min(50, Number(settings.starboardThreshold) || 3));
    const existing = getStarboardEntry(message.guild.id, message.id);
    const destination = await message.guild.channels.fetch(settings.starboardChannelId).catch(() => null);
    const botMember = message.guild.members.me ?? await message.guild.members.fetchMe().catch(() => null);
    const permissions = destination?.permissionsFor(botMember);
    if (!destination?.isTextBased() || !permissions?.has([
      'ViewChannel', 'SendMessages', 'EmbedLinks', 'ReadMessageHistory'
    ])) return;

    if (count < threshold) {
      if (existing) {
        const posted = await destination.messages.fetch(existing.starboardMessageId).catch(() => null);
        if (posted) await posted.delete().catch(() => null);
        await removeStarboardEntry(message.guild.id, message.id);
      }
      return;
    }

    const description = (message.content || '').trim().slice(0, 3900) || '*No text content.*';
    const embed = {
      color: 0xF1C40F,
      author: { name: message.author.tag, icon_url: message.author.displayAvatarURL() },
      description,
      fields: [{ name: 'Source', value: '[Jump to message](' + message.url + ') • <#' + message.channelId + '>' }],
      footer: { text: '⭐ ' + count + ' • ' + message.guild.name },
      timestamp: message.createdAt.toISOString(),
    };
    const image = message.attachments.find(file => /\.(png|jpe?g|gif|webp)(\?|$)/i.test(file.url));
    if (image) embed.image = { url: image.url };

    if (existing) {
      const posted = await destination.messages.fetch(existing.starboardMessageId).catch(() => null);
      if (posted) {
        await posted.edit({ embeds: [embed], allowedMentions: { parse: [] } });
        return;
      }
      await removeStarboardEntry(message.guild.id, message.id);
    }

    const posted = await destination.send({ embeds: [embed], allowedMentions: { parse: [] } });
    await saveStarboardEntry({
      guildId: message.guild.id,
      sourceMessageId: message.id,
      sourceChannelId: message.channelId,
      starboardChannelId: destination.id,
      starboardMessageId: posted.id,
    });
  } catch (error) {
    logger.warn('Starboard reaction sync failed', {
      guildId: reaction.message?.guildId,
      messageId: reaction.message?.id,
      error: error.message,
    });
  }
}

client.on(Events.MessageReactionAdd, syncStarboardReaction);
client.on(Events.MessageReactionRemove, syncStarboardReaction);

client.on(Events.VoiceStateUpdate, async (oldState, newState) => {
  const member = newState.member || oldState.member;
  if (!member || member.user.bot) return;
  const settings = getGuildSettings(member.guild.id);
  if (!isModuleEnabled(member.guild.id, 'server-management')) return;
  if (newState.channelId && newState.channelId === settings.tempVoiceJoinChannelId) {
    const category = settings.tempVoiceCategoryId ? await member.guild.channels.fetch(settings.tempVoiceCategoryId).catch(() => null) : null;
    const prefix = settings.tempVoicePrefix || '➕・';
    try {
      const room = await member.guild.channels.create({
        name: (prefix + member.user.username).slice(0, 100),
        type: 2,
        parent: category?.type === 4 ? category.id : null,
        permissionOverwrites: [
          { id: member.guild.roles.everyone.id, allow: ['ViewChannel', 'Connect', 'Speak'] },
          { id: member.id, allow: ['ViewChannel', 'Connect', 'Speak', 'ManageChannels', 'MoveMembers'] }
        ],
        reason: 'VANTA temporary voice room for ' + member.user.tag
      });
      try {
        await member.voice.setChannel(room);
      } catch (moveError) {
        await room.delete('Could not move room owner').catch(() => null);
        throw moveError;
      }
      const latest = getGuildSettings(member.guild.id);
      await updateGuildSettings(member.guild.id, { tempVoiceChannelIds: [...new Set([...(latest.tempVoiceChannelIds || []), room.id])] });
    } catch (error) {
      logger.warn('Could not create temporary voice room', { guildId: member.guild.id, userId: member.id, error: error.message });
    }
  }
  const oldChannel = oldState.channel;
  if (oldChannel && (settings.tempVoiceChannelIds || []).includes(oldChannel.id) && oldChannel.members.size === 0) {
    await oldChannel.delete('VANTA temporary voice room is empty').catch(() => null);
    const latest = getGuildSettings(member.guild.id);
    await updateGuildSettings(member.guild.id, { tempVoiceChannelIds: (latest.tempVoiceChannelIds || []).filter(id => id !== oldChannel.id) });
  }
});

client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
  const settings = getGuildSettings(newMember.guild.id);
  if (!isModuleEnabled(newMember.guild.id, 'server-management')) return;
  if (!settings.verifiedRoleId || !settings.unverifiedRoleId) return;
  const lostVerified = oldMember.roles.cache.has(settings.verifiedRoleId) && !newMember.roles.cache.has(settings.verifiedRoleId);
  if (!lostVerified || newMember.roles.cache.has(settings.unverifiedRoleId)) return;
  const role = await newMember.guild.roles.fetch(settings.unverifiedRoleId).catch(() => null);
  const botMember = newMember.guild.members.me;
  if (role && botMember?.permissions.has('ManageRoles') && role.position < botMember.roles.highest.position) {
    await newMember.roles.add(role, 'Verified role removed; restore verification restriction').catch(error => logger.warn('Could not restore Not Verified role', { guildId:newMember.guild.id, userId:newMember.id, error:error.message }));
  }
});
client.on(Events.GuildMemberRemove, async (member) => {
  await removeMemberMilestoneMember(member.guild.id, member.id).catch(error => logger.warn('Could not clear member milestone record', { guildId: member.guild.id, userId: member.id, error: error.message }));
  await sendLog(member.guild, { content: `📤 **Member left**: ${member.user?.tag || member.id} (${member.id})` });
});
client.on(Events.MessageDelete, async (message) => {
  if (!message.guild || message.author?.bot) return;
  await sendLog(message.guild, { content: `🗑️ **Message deleted** in <#${message.channelId}> by ${message.author ? `<@${message.author.id}>` : 'unknown user'}\n${(message.content || '[No cached message content]').slice(0, 1500)}` });
});
client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
  if (!newMessage.guild || newMessage.author?.bot) return;
  if (oldMessage.partial) await oldMessage.fetch().catch(() => null);
  if (!oldMessage.content || oldMessage.content === newMessage.content) return;
  await sendLog(newMessage.guild, { content: `✏️ **Message edited** in <#${newMessage.channelId}> by <@${newMessage.author.id}>\nBefore: ${oldMessage.content.slice(0, 700)}\nAfter: ${newMessage.content.slice(0, 700)}` });
});

client.on(Events.MessageCreate, async (message) => {
  if (!message.guild || message.author.bot || !message.content) return;
  const workflows = getEnabledAutomationWorkflows(message.guild.id, 'keyword');
  for (const workflow of workflows) {
    if (!matchesAutomationTrigger(workflow, {
      guildId: message.guild.id,
      content: message.content,
      authorId: message.author.id,
    })) continue;
    await runAutomationWorkflow(workflow, client, 'message:' + message.id, 'keyword');
  }
});

client.on(Events.GuildMemberAdd, async (member) => {
  if (!member.guild) return;
  const workflows = getEnabledAutomationWorkflows(member.guild.id, 'member_join');
  for (const workflow of workflows) {
    if (!matchesAutomationTrigger(workflow, { guildId: member.guild.id, type: 'member_join' })) continue;
    await runAutomationWorkflow(workflow, client, 'member:' + member.id + ':' + member.joinedTimestamp, 'member_join', { memberId: member.id });
  }
});

await loadStore();
await loadCommands();
let backgroundTaskRunning = false;
let lastAnalyticsPurgeAt = 0;
setInterval(async () => {
  if (backgroundTaskRunning) return;
  backgroundTaskRunning = true;
  try {
  if (Date.now() - lastAnalyticsPurgeAt >= 24 * 60 * 60 * 1000) {
    await purgeExpiredGuildAnalytics();
    lastAnalyticsPurgeAt = Date.now();
  }
  for (const event of getDueCommunityEventReminders()) {
    if (!isModuleEnabled(event.guildId, 'community')) continue;
    const channel = await client.channels.fetch(event.channelId).catch(() => null);
    if (!channel?.isTextBased()) continue;
    const attendeeMentions = event.attendees.slice(0, 100).map(id => '<@' + id + '>');
    const sent = await channel.send({
      content: '⏰ **Reminder:** **' + event.name + '** starts <t:' + Math.floor(event.startsAt / 1000) + ':R>.' + (attendeeMentions.length ? '\n' + attendeeMentions.join(' ') : ''),
      allowedMentions: { users: event.attendees.slice(0, 100) },
    }).catch(() => null);
    if (sent) await markCommunityEventReminderSent(event.guildId, event.id);
  }
  for (const workflow of getDueAutomationWorkflows()) {
    if (!isModuleEnabled(workflow.guildId, 'automation')) continue;
    if (!matchesAutomationTrigger(workflow, { guildId: workflow.guildId, type: 'scheduled', now: Date.now() })) continue;
    await runAutomationWorkflow(workflow, client, 'scheduled:' + workflow.runAt, 'scheduled');
  }
  const completedEvents = await completeCommunityEvents();
  const eventCommand = client.commandHandlers.get('event');
  if (eventCommand?.syncEventMessage) {
    for (const event of completedEvents) {
      const guild = client.guilds.cache.get(event.guildId);
      if (guild) await eventCommand.syncEventMessage(guild, event);
    }
  }
  for (const reminder of getDueReminders()) {
    if (!isModuleEnabled(reminder.guildId, 'community')) continue;
    const channel = await client.channels.fetch(reminder.channelId).catch(() => null);
    if (channel?.isTextBased()) await channel.send({ content: '⏰ <@' + reminder.userId + '> Reminder: ' + reminder.message, allowedMentions: { users: [reminder.userId] } }).catch(() => null);
    await removeReminder(reminder.id);
  }
  const nowDate = new Date();
  for (const anniversary of getDueMemberAnniversaries(nowDate)) {
    if (!isModuleEnabled(anniversary.guildId, 'community')) continue;
    const settings = getGuildSettings(anniversary.guildId);
    if (!settings.memberMilestonesChannelId) continue;
    const channel = await client.channels.fetch(settings.memberMilestonesChannelId).catch(() => null);
    if (!channel?.isTextBased()) continue;
    const suffix = anniversary.years === 1 ? 'year' : 'years';
    const sent = await channel.send({ content: '🎉 Happy server anniversary, <@' + anniversary.userId + '>! You have been part of this community for **' + anniversary.years + ' ' + suffix + '**!', allowedMentions: { users: [anniversary.userId] } }).catch(() => null);
    if (sent) await markMemberAnniversaryAnnounced(anniversary.guildId, anniversary.userId, anniversary.years);
  }
  const birthdayDate = nowDate.toISOString().slice(5, 10);
  const birthdayDateKey = nowDate.toISOString().slice(0, 10);
  for (const birthday of getBirthdaysToday(birthdayDate)) {
    if (!isModuleEnabled(birthday.guildId, 'community')) continue;
    const settings = getGuildSettings(birthday.guildId);
    if (!settings.birthdayChannelId || hasBirthdayAnnounced(birthday.guildId, birthday.userId, birthdayDateKey)) continue;
    const channel = await client.channels.fetch(settings.birthdayChannelId).catch(() => null);
    if (!channel?.isTextBased()) continue;
    const sent = await channel.send({ content: '🎂 Happy birthday, <@' + birthday.userId + '>! The VANTA community wishes you an awesome day!', allowedMentions: { users: [birthday.userId] } }).catch(() => null);
    if (sent) await markBirthdayAnnounced(birthday.guildId, birthday.userId, birthdayDateKey);
  }
  for (const guild of client.guilds.cache.values()) {
    if (!isModuleEnabled(guild.id, 'community')) continue;
    for (const giveaway of getGiveaways(guild.id).filter(g => g.endsAt <= Date.now())) {
      const channel = await guild.channels.fetch(giveaway.channelId).catch(() => null);
      const message = channel?.isTextBased() ? await channel.messages.fetch(giveaway.id).catch(() => null) : null;
      const reaction = message?.reactions.cache.get('🎉');
      const users = reaction ? await reaction.users.fetch().catch(() => null) : null;
      const entrants = users ? [...users.values()].filter(u => !u.bot) : [];
      const winner = entrants.length ? entrants[Math.floor(Math.random() * entrants.length)] : null;
      await endGiveaway(giveaway.id, winner?.id ?? null);
      if (channel?.isTextBased()) await channel.send(winner ? '🎊 Congratulations ' + winner + '! You won **' + giveaway.prize + '**.' : 'The giveaway for **' + giveaway.prize + '** ended with no entries.').catch(() => null);
    }
  }

  } catch (error) {
    logger.error('Background task failed', { error: error instanceof Error ? error.message : String(error) });
  } finally {
    backgroundTaskRunning = false;
  }
}, 15000);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    logger.info('Shutting down VANTA', { signal });
    client.destroy();
    process.exit(0);
  });
}
await client.login(config.token);
