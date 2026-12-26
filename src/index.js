import { Client, Collection, Events, GatewayIntentBits } from 'discord.js';
import { readdir } from 'node:fs/promises';
import { config } from './config.js';
import { logger } from './logger.js';
import { loadStore, getGuildSettings, addCase } from './lib/store.js';

const client = new Client({ intents: [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildMembers,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.MessageContent,
] });
client.commands = new Collection();
const recentMessages = new Map();

async function loadCommands() {
  const files = (await readdir(new URL('./commands/', import.meta.url))).filter((file) => file.endsWith('.js'));
  for (const file of files) {
    const command = await import(new URL(`./commands/${file}`, import.meta.url));
    if (!command.data?.name || typeof command.execute !== 'function') {
      logger.warn('Skipping invalid command module', { file });
      continue;
    }
    client.commands.set(command.data.name, command);
    logger.info('Loaded command', { name: command.data.name });
  }
}
async function sendLog(guild, payload) {
  const channelId = getGuildSettings(guild.id).logChannelId;
  if (!channelId) return;
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (channel?.isTextBased()) await channel.send(payload).catch((error) => logger.warn('Could not send log', { error: error.message }));
}

client.once(Events.ClientReady, (readyClient) => {
  logger.info('VANTA is online', { tag: readyClient.user.tag, guilds: readyClient.guilds.cache.size, commands: client.commands.size });
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = client.commands.get(interaction.commandName);
  if (!command) return interaction.reply({ content: 'That command is not available yet.', ephemeral: true });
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
  const settings = getGuildSettings(message.guild.id).automod;
  if (!settings.enabled) return;
  const content = message.content.toLowerCase();
  let reason = null;
  if (settings.blockInvites && /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+/i.test(message.content)) reason = 'Discord invite link';
  if (!reason && message.mentions.users.size > settings.maxMentions) reason = 'Mention spam';
  if (!reason && settings.blockedWords.some((word) => content.includes(word))) reason = 'Filtered word';
  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now(), previous = (recentMessages.get(key) || []).filter((time) => now - time < settings.windowSeconds * 1000);
  previous.push(now); recentMessages.set(key, previous);
  if (!reason && previous.length > settings.maxMessages) reason = 'Message spam';
  if (!reason) return;
  await message.delete().catch(() => null);
  await addCase({ type: 'AUTOMOD', guildId: message.guild.id, userId: message.author.id, moderatorId: client.user.id, reason, createdAt: new Date().toISOString() });
  await sendLog(message.guild, { content: `🛡️ **Automod action**\nMember: <@${message.author.id}>\nReason: ${reason}\nChannel: <#${message.channel.id}>` });
});

client.on(Events.GuildMemberAdd, async (member) => {
  const settings = getGuildSettings(member.guild.id);
  if (settings.welcomeChannelId) {
    const channel = await member.guild.channels.fetch(settings.welcomeChannelId).catch(() => null);
    if (channel?.isTextBased()) {
      const text = settings.welcomeMessage.replaceAll('{user}', `<@${member.id}>`).replaceAll('{server}', member.guild.name).replaceAll('{count}', String(member.guild.memberCount));
      await channel.send({ content: text }).catch(() => null);
    }
  }
  await sendLog(member.guild, { content: `📥 **Member joined**: ${member.user.tag} (${member.id})` });
});
client.on(Events.GuildMemberRemove, async (member) => {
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

await loadStore();
await loadCommands();
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    logger.info('Shutting down VANTA', { signal });
    client.destroy();
    process.exit(0);
  });
}
await client.login(config.token);
