import { SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder } from 'discord.js';
export const data = new SlashCommandBuilder().setName('announce').setDescription('Post an announcement.').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
 .addStringOption(o=>o.setName('message').setDescription('Announcement text').setMaxLength(3500).setRequired(true))
 .addChannelOption(o=>o.setName('channel').setDescription('Where to post').addChannelTypes(ChannelType.GuildText));
export async function execute(interaction) {
 const channel=interaction.options.getChannel('channel')||interaction.channel;
 const embed=new EmbedBuilder().setColor(0x9B6DFF).setTitle('📢 Announcement').setDescription(interaction.options.getString('message')).setFooter({text:`Posted by ${interaction.user.tag}`}).setTimestamp();
 await channel.send({embeds:[embed]});
 await interaction.reply({content:`Announcement posted in ${channel}.`,ephemeral:true});
}
