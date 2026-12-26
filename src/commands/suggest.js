import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('suggest').setDescription('Submit a server suggestion.').addStringOption(o=>o.setName('idea').setDescription('Your suggestion').setMinLength(5).setMaxLength(1500).setRequired(true));
export async function execute(interaction) {
 const channelId=getGuildSettings(interaction.guildId).suggestionsChannelId;
 if(!channelId) return interaction.reply({content:'Suggestions are not configured yet. Ask an administrator to use /setsuggestions.',ephemeral:true});
 const channel=await interaction.guild.channels.fetch(channelId).catch(()=>null);
 if(!channel?.isTextBased()) return interaction.reply({content:'The suggestions channel is unavailable. Ask an administrator to reconfigure it.',ephemeral:true});
 const embed=new EmbedBuilder().setColor(0x9B6DFF).setTitle('💡 New suggestion').setDescription(interaction.options.getString('idea')).setFooter({text:`Suggested by ${interaction.user.tag} • ID ${interaction.user.id}`}).setTimestamp();
 const post=await channel.send({embeds:[embed]});
 await post.react('👍'); await post.react('👎');
 await interaction.reply({content:'Your suggestion has been submitted!',ephemeral:true});
}
