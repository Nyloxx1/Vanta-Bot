import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings, consumeAIQuota } from '../lib/store.js';
import { generateFAQAnswer, isAIProviderConfigured, AI_LIMITS } from '../lib/ai-provider.js';

export const data = new SlashCommandBuilder()
  .setName('ai')
  .setDescription('Optional FAQ assistant using approved server knowledge.')
  .addSubcommand(s => s.setName('enable').setDescription('Enable the FAQ assistant for this server.'))
  .addSubcommand(s => s.setName('disable').setDescription('Disable the FAQ assistant for this server.'))
  .addSubcommand(s => s.setName('knowledge-set').setDescription('Set the administrator-approved FAQ knowledge.')
    .addStringOption(o => o.setName('content').setDescription('FAQ, server rules or approved help text (max 5,000 chars)').setRequired(true).setMaxLength(5000)))
  .addSubcommand(s => s.setName('knowledge-clear').setDescription('Clear the saved FAQ knowledge.'))
  .addSubcommand(s => s.setName('ask').setDescription('Ask a question using only the approved FAQ knowledge.')
    .addStringOption(o => o.setName('question').setDescription('Your question (max 500 characters)').setRequired(true).setMaxLength(500)));

function canManage(i) {
  return i.memberPermissions?.has(PermissionFlagsBits.ManageGuild) || i.guild?.ownerId === i.user.id;
}

export async function execute(i) {
  if (!i.inGuild()) return i.reply({ content: 'The AI FAQ assistant is only available inside a server.', ephemeral: true });
  const action = i.options.getSubcommand();
  if (action === 'enable') {
    if (!canManage(i)) return i.reply({ content: 'You need Manage Server to enable the AI assistant.', ephemeral: true });
    if (!isAIProviderConfigured()) return i.reply({ content: 'The AI provider is not configured. Set OPENAI_API_KEY and OPENAI_MODEL in the bot environment first.', ephemeral: true });
    await updateGuildSettings(i.guildId, { aiEnabled: true });
    return i.reply({ content: '✅ The FAQ assistant is enabled. Members can ask questions using only the knowledge configured by server administrators. Daily limits: ' + AI_LIMITS.guildRequestsPerUtcDay + ' per server and ' + AI_LIMITS.userRequestsPerUtcDay + ' per member.', ephemeral: true });
  }
  if (action === 'disable') {
    if (!canManage(i)) return i.reply({ content: 'You need Manage Server to disable the AI assistant.', ephemeral: true });
    await updateGuildSettings(i.guildId, { aiEnabled: false });
    return i.reply({ content: 'The AI FAQ assistant is disabled. Your approved knowledge has been retained.', ephemeral: true });
  }
  if (action === 'knowledge-set') {
    if (!canManage(i)) return i.reply({ content: 'You need Manage Server to edit the approved FAQ knowledge.', ephemeral: true });
    const content = i.options.getString('content', true).trim();
    if (!content) return i.reply({ content: 'Enter some approved FAQ or help content.', ephemeral: true });
    await updateGuildSettings(i.guildId, { aiKnowledge: content });
    return i.reply({ content: '✅ Saved the approved FAQ knowledge (' + content.length + ' characters). It is only sent to the provider when a member asks a question while the assistant is enabled.', ephemeral: true });
  }
  if (action === 'knowledge-clear') {
    if (!canManage(i)) return i.reply({ content: 'You need Manage Server to clear the approved FAQ knowledge.', ephemeral: true });
    await updateGuildSettings(i.guildId, { aiKnowledge: '' });
    return i.reply({ content: 'Approved FAQ knowledge cleared.', ephemeral: true });
  }
  const settings = getGuildSettings(i.guildId);
  if (!settings.aiEnabled) return i.reply({ content: 'The FAQ assistant is disabled in this server. An administrator can configure it with /ai knowledge-set and /ai enable.', ephemeral: true });
  if (!settings.aiKnowledge) return i.reply({ content: 'No approved FAQ knowledge is configured yet. Ask an administrator to use /ai knowledge-set.', ephemeral: true });
  if (!isAIProviderConfigured()) return i.reply({ content: 'The AI provider is not configured. Ask an administrator to check the bot environment.', ephemeral: true });
  const quota = await consumeAIQuota(i.guildId, i.user.id);
  if (!quota.ok) return i.reply({ content: quota.reason === 'guild-limit' ? 'This server has reached its daily AI FAQ limit.' : 'You have reached your daily AI FAQ limit.', ephemeral: true });
  await i.deferReply({ ephemeral: true });
  try {
    const answer = await generateFAQAnswer({ knowledge: settings.aiKnowledge, question: i.options.getString('question', true) });
    return i.editReply({ content: answer });
  } catch (error) {
    return i.editReply({ content: error.message || 'The AI FAQ assistant is temporarily unavailable.' });
  }
}
