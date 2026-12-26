import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { updateGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('setlogs').setDescription('Choose where VANTA sends server event logs.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(o=>o.setName('channel').setDescription('Log channel').addChannelTypes(ChannelType.GuildText).setRequired(true));
export async function execute(interaction) {
 const channel=interaction.options.getChannel('channel');
 await updateGuildSettings(interaction.guildId,{logChannelId:channel.id});
 await interaction.reply({content:`Server logs will be sent to ${channel}.`,ephemeral:true});
}
