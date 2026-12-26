import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { updateGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('setverification').setDescription('Create a button verification panel that grants a role.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addChannelOption(o=>o.setName('channel').setDescription('Channel where the verification panel will be posted').setRequired(true))
  .addRoleOption(o=>o.setName('role').setDescription('Role members receive after verification').setRequired(true));
export async function execute(interaction) {
  const channel=interaction.options.getChannel('channel'); const role=interaction.options.getRole('role');
  if (!channel.isTextBased() || !channel.guild) return interaction.reply({content:'Choose a text channel in this server.',ephemeral:true});
  if (role.id===interaction.guildId || role.managed || role.position>=interaction.guild.members.me.roles.highest.position) return interaction.reply({content:'Choose a normal role that is below VANTA’s highest role. I cannot assign @everyone, integration roles, or roles above me.',ephemeral:true});
  await updateGuildSettings(interaction.guildId,{verificationChannelId:channel.id,verificationRoleId:role.id,verifyChannelId:channel.id,verifiedRoleId:role.id});
  const embed=new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Server verification').setDescription('Welcome! Press the button below, then solve a quick arithmetic check to verify and receive access to the server.');
  const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('vanta_verify').setLabel('Verify me').setStyle(ButtonStyle.Success).setEmoji('✅'));
  await channel.send({embeds:[embed],components:[row]});
  await interaction.reply({content:'Verification panel posted in '+channel+'. Members who press **Verify me** will receive '+role+'.',ephemeral:true});
}
