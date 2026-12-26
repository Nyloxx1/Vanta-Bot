import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';
export const data=new SlashCommandBuilder().setName('raidprotection').setDescription('Configure join-spike and young-account alerts.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
.addSubcommand(s=>s.setName('configure').setDescription('Set detection sensitivity.').addIntegerOption(o=>o.setName('joins').setDescription('Join count that triggers an alert').setMinValue(3).setMaxValue(50).setRequired(true)).addIntegerOption(o=>o.setName('window').setDescription('Detection window in seconds').setMinValue(5).setMaxValue(120).setRequired(true)).addIntegerOption(o=>o.setName('account_age_hours').setDescription('Flag accounts younger than this (0 disables)').setMinValue(0).setMaxValue(720).setRequired(true)))
.addSubcommand(s=>s.setName('enable').setDescription('Enable raid alerts.')).addSubcommand(s=>s.setName('disable').setDescription('Disable raid alerts.')).addSubcommand(s=>s.setName('status').setDescription('Show current settings.'));
export async function execute(i){
 if(!i.guild)return i.reply({content:'Use this command inside a server.',ephemeral:true});
 const s=getGuildSettings(i.guildId),cfg=s.raidProtection||{enabled:true,threshold:8,windowSeconds:20,minimumAccountAgeHours:24},sub=i.options.getSubcommand();
 if(sub==='enable'||sub==='disable'){await updateGuildSettings(i.guildId,{raidProtection:{...cfg,enabled:sub==='enable'}});return i.reply({content:'Raid alerts '+(sub==='enable'?'enabled':'disabled')+'.',ephemeral:true});}
 if(sub==='configure'){const threshold=i.options.getInteger('joins'),windowSeconds=i.options.getInteger('window'),minimumAccountAgeHours=i.options.getInteger('account_age_hours');await updateGuildSettings(i.guildId,{raidProtection:{...cfg,threshold,windowSeconds,minimumAccountAgeHours}});return i.reply({content:'Saved: '+threshold+' joins in '+windowSeconds+' seconds; flag accounts younger than '+minimumAccountAgeHours+' hours.',ephemeral:true});}
 return i.reply({content:'Enabled: '+(cfg.enabled?'yes':'no')+'\nThreshold: '+cfg.threshold+' joins / '+cfg.windowSeconds+' seconds\nYoung-account threshold: '+cfg.minimumAccountAgeHours+' hours\nVANTA currently alerts staff; it does not automatically punish members.',ephemeral:true});
}
