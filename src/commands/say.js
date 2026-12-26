import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
export const data = new SlashCommandBuilder().setName('say').setDescription('Make VANTA post a message.').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addStringOption(o=>o.setName('message').setDescription('Message to post').setMaxLength(1900).setRequired(true));
export async function execute(interaction) {
 await interaction.channel.send({content:interaction.options.getString('message'),allowedMentions:{parse:[]}});
 await interaction.reply({content:'Message posted.',ephemeral:true});
}
