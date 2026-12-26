import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { auditGuild } from '../lib/server-config.js';
import { getGuildSettings } from '../lib/store.js';
export const data=new SlashCommandBuilder().setName('serverhealth').setDescription('Audit VANTA permissions and server configuration.').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
export async function execute(i){
 if(!i.guild)return i.reply({content:'Use this command inside a server.',ephemeral:true});
 await i.deferReply({ephemeral:true});
 const g=i.guild,s=getGuildSettings(g.id),a=auditGuild(g,s),me=g.members.me;
 const checks=[['Manage Channels',PermissionFlagsBits.ManageChannels],['Manage Roles',PermissionFlagsBits.ManageRoles],['Move Members',PermissionFlagsBits.MoveMembers],['View Channels',PermissionFlagsBits.ViewChannel],['Send Messages',PermissionFlagsBits.SendMessages],['Read Message History',PermissionFlagsBits.ReadMessageHistory]];
 const missing=checks.filter(([,p])=>!me?.permissions.has(p)).map(([n])=>n),warnings=[...a.warnings,...missing.map(n=>'VANTA is missing '+n+'.')];
 if(!s.logChannelId)warnings.push('No log channel is configured.');
 if(!s.staffRoleId)warnings.push('No staff role is configured for private channel templates.');
 const e=new EmbedBuilder().setColor(warnings.length?0xE0A030:0x35B86B).setTitle('VANTA • Server health').setDescription('Scanned '+g.roles.cache.size+' roles and '+g.channels.cache.size+' channels.').addFields({name:'Bot permissions',value:missing.length?'Missing: '+missing.join(', '):'Core permissions available'},{name:'Configuration warnings',value:warnings.slice(0,8).map(x=>'⚠️ '+x).join('\n').slice(0,1000)||'No obvious issues found.'},{name:'Channel roles',value:'Member: '+(s.memberRoleId?'<@&'+s.memberRoleId+'>':'Not set')+'\nStaff: '+(s.staffRoleId?'<@&'+s.staffRoleId+'>':'Not set'),inline:true},{name:'Verification',value:a.verificationConfigured?'Configured':'Not configured',inline:true}).setTimestamp();
 return i.editReply({embeds:[e]});
}
