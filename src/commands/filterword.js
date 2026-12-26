import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
export const data = new SlashCommandBuilder().setName('filterword').setDescription('Add or remove a word from the automod filter.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
 .addStringOption(o=>o.setName('action').setDescription('Choose an action').setRequired(true).addChoices({name:'Add',value:'add'},{name:'Remove',value:'remove'}))
 .addStringOption(o=>o.setName('word').setDescription('Word or phrase (2–40 characters)').setMinLength(2).setMaxLength(40).setRequired(true));
export async function execute(interaction) {
 const action=interaction.options.getString('action'), word=interaction.options.getString('word').trim().toLowerCase();
 if(word.length<2)return interaction.reply({content:'Enter at least two non-space characters.',ephemeral:true});
 const settings=getGuildSettings(interaction.guildId), words=[...settings.automod.blockedWords];
 if(action==='add') { if(!words.includes(word)) words.push(word); }
 else { const i=words.indexOf(word); if(i!==-1) words.splice(i,1); }
 await updateGuildSettings(interaction.guildId,{automod:{blockedWords:words}});
 await interaction.reply({content:`Filter word **${word}** ${action==='add'?'added':'removed'}.`,ephemeral:true});
}
