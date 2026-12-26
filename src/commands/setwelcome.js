import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { updateGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('setwelcome').setDescription('Configure member welcome messages.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
 .addChannelOption(o=>o.setName('channel').setDescription('Welcome channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
 .addStringOption(o=>o.setName('message').setDescription('Use {user}, {server}, and {count}').setMaxLength(1000));
export async function execute(interaction) {
 const channel=interaction.options.getChannel('channel'), message=interaction.options.getString('message');
 const patch={welcomeChannelId:channel.id};
 if(message!==null) patch.welcomeMessage=message;
 await updateGuildSettings(interaction.guildId,patch);
 await interaction.reply({content:`Welcome messages configured for ${channel}.`,ephemeral:true});
}
