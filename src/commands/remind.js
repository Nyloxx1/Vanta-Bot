import {SlashCommandBuilder} from 'discord.js';
import {addReminder} from '../lib/store.js';
export const data=new SlashCommandBuilder().setName('remind').setDescription('Set a reminder').addIntegerOption(o=>o.setName('minutes').setDescription('Minutes from now (1–10080)').setMinValue(1).setMaxValue(10080).setRequired(true)).addStringOption(o=>o.setName('message').setDescription('What to remind you about').setMaxLength(500).setRequired(true));
export async function execute(i){const minutes=i.options.getInteger('minutes'),message=i.options.getString('message');await addReminder({id: i.id,guildId:i.guildId,userId:i.user.id,channelId:i.channelId,dueAt:Date.now()+minutes*60000,message});await i.reply({content:'⏰ I’ll remind you in '+minutes+' minute(s).',ephemeral:true});}
