import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { updateGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('setsuggestions').setDescription('Choose the suggestions channel.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(o=>o.setName('channel').setDescription('Suggestions channel').addChannelTypes(ChannelType.GuildText).setRequired(true));
export async function execute(interaction) {
 const channel=interaction.options.getChannel('channel');
 await updateGuildSettings(interaction.guildId,{suggestionsChannelId:channel.id});
 await interaction.reply({content:`Suggestions will be sent to ${channel}.`,ephemeral:true});
}
