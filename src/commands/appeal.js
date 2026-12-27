import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { createAppeal, getAppeals, getAppeal, reviewAppeal } from '../lib/store.js';
import { validateAppealReason } from '../lib/appeals.js';

const staffPermission = PermissionFlagsBits.ModerateMembers;
export const data = new SlashCommandBuilder()
  .setName('appeal')
  .setDescription('Submit or review a moderation appeal.')
  .addSubcommand(s => s.setName('submit').setDescription('Appeal a moderation action.').addStringOption(o => o.setName('reason').setDescription('Explain why this action should be reconsidered.').setRequired(true).setMaxLength(1000)).addStringOption(o => o.setName('reference').setDescription('Optional case ID or context').setMaxLength(100)))
  .addSubcommand(s => s.setName('list').setDescription('List pending appeals for this server.'))
  .addSubcommand(s => s.setName('review').setDescription('Accept or deny an appeal.').addStringOption(o => o.setName('appeal_id').setDescription('Appeal ID, e.g. AP-1234ABCD').setRequired(true).setMaxLength(11)).addStringOption(o => o.setName('decision').setDescription('Decision').setRequired(true).addChoices({name:'Accept',value:'accepted'},{name:'Deny',value:'denied'})).addStringOption(o => o.setName('note').setDescription('Staff response (optional)').setMaxLength(500)));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Appeals only work inside a server.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  const isStaff = interaction.memberPermissions?.has(staffPermission);
  if (sub !== 'submit' && !isStaff) return interaction.reply({ content: 'You need the Moderate Members permission to manage appeals.', ephemeral: true });
  if (sub === 'submit') {
    const reason = interaction.options.getString('reason').trim();
    if (!validateAppealReason(reason)) return interaction.reply({ content: 'Please provide a meaningful appeal reason between 20 and 1000 characters.', ephemeral: true });
    const reference = interaction.options.getString('reference')?.trim() || null;
    const existing = getAppeals(interaction.guildId, 'pending').find(item => item.userId === interaction.user.id);
    if (existing) return interaction.reply({ content: 'You already have a pending appeal (' + existing.id + '). Staff must review it before you submit another.', ephemeral: true });
    const appeal = await createAppeal({ guildId: interaction.guildId, userId: interaction.user.id, reason, reference });
    return interaction.reply({ content: 'Your appeal has been submitted. Reference: ' + appeal.id + '. Staff can review it with /appeal list. Submitting an appeal does not automatically remove a punishment.', ephemeral: true });
  }
  if (sub === 'list') {
    const rows = getAppeals(interaction.guildId, 'pending').slice(0, 10);
    if (!rows.length) return interaction.reply({ content: 'There are no pending appeals.', ephemeral: true });
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('Pending moderation appeals')
      .setDescription(rows.map(item => '**' + item.id + '** • <@' + item.userId + '>\n' + item.reason.slice(0, 180) + (item.reference ? '\nReference: ' + item.reference : '') + '\nSubmitted <t:' + Math.floor(new Date(item.submittedAt).getTime()/1000) + ':R>').join('\n\n'))
      .setFooter({ text: 'Review with /appeal review • Showing up to 10 pending appeals' });
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }
  const appealId = interaction.options.getString('appeal_id').trim().toUpperCase();
  const current = getAppeal(interaction.guildId, appealId);
  if (!current) return interaction.reply({ content: 'Appeal not found in this server.', ephemeral: true });
  if (current.status !== 'pending') return interaction.reply({ content: 'That appeal has already been reviewed as ' + current.status + '.', ephemeral: true });
  const decision = interaction.options.getString('decision');
  const note = interaction.options.getString('note')?.trim() || '';
  const result = await reviewAppeal(interaction.guildId, appealId, interaction.user.id, decision, note);
  if (result.error) return interaction.reply({ content: 'This appeal could not be reviewed: ' + result.error + '.', ephemeral: true });
  const appeal = result.appeal;
  return interaction.reply({ content: 'Appeal ' + appeal.id + ' marked ' + appeal.status + ' for <@' + appeal.userId + '>. ' + (note ? 'Staff note: ' + note : 'No staff note added.') + '\nThis records the decision only; moderators must separately change any Discord punishment.', allowedMentions: { users: [appeal.userId] } });
}
