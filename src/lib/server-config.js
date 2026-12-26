import { PermissionFlagsBits, PermissionsBitField } from 'discord.js';
const VIEW = PermissionFlagsBits.ViewChannel;
const STAFF_WORDS = /staff|moderator|mod[-_ ]?log|admin|management|team|internal|private/i;
const RULES_WORDS = /rules|verify|verification|welcome|start[-_ ]?here|read[-_ ]?me/i;
function isRelevant(c){return c.isTextBased()||c.isVoiceBased();}
function classify(c){const n=(c.name||'')+' '+(c.parent?.name||'');return STAFF_WORDS.test(n)?'staff':RULES_WORDS.test(n)?'entry':'member';}
function snapshot(c){return c.permissionOverwrites.cache.map(o=>({id:o.id,type:o.type,allow:o.allow.bitfield.toString(),deny:o.deny.bitfield.toString()}));}
export function auditGuild(guild,s={}){
 const roles=[...guild.roles.cache.values()].sort((a,b)=>b.position-a.position);
 const channels=[...guild.channels.cache.values()].filter(isRelevant).sort((a,b)=>(a.rawPosition??0)-(b.rawPosition??0));
 const warnings=[]; const exists=id=>Boolean(id&&guild.channels.cache.has(id));
 if(!guild.roles.cache.has(s.verifiedRoleId))warnings.push('Verified role is missing or not configured.');
 if(!guild.roles.cache.has(s.unverifiedRoleId))warnings.push('Not Verified role is missing or not configured.');
 if(!exists(s.rulesChannelId))warnings.push('Rules channel is missing or not configured.');
 if(!exists(s.verifyChannelId))warnings.push('Verification channel is missing or not configured.');
 for(const c of channels){const ow=c.permissionOverwrites.cache.get(guild.roles.everyone.id);if(classify(c)==='staff'&&ow?.allow.has(VIEW))warnings.push('#'+c.name+' looks staff-only but @everyone can view it.');}
 return {roles:roles.map(r=>({id:r.id,name:r.name,position:r.position,administrator:r.permissions.has(PermissionFlagsBits.Administrator),managed:r.managed})),channels:channels.map(c=>({id:c.id,name:c.name,category:c.parent?.name||'No category',type:c.isVoiceBased()?'voice':'text',classification:classify(c),synced:c.permissionsLocked??false})),warnings,verificationConfigured:Boolean(guild.roles.cache.has(s.verifiedRoleId)&&guild.roles.cache.has(s.unverifiedRoleId)&&exists(s.rulesChannelId)&&exists(s.verifyChannelId))};
}
export function buildPermissionPlan(guild,s){
 const verified=guild.roles.cache.get(s.verifiedRoleId),unverified=guild.roles.cache.get(s.unverifiedRoleId),rules=guild.channels.cache.get(s.rulesChannelId),verify=guild.channels.cache.get(s.verifyChannelId);
 if(!verified||!unverified||!rules?.isTextBased()||!verify?.isTextBased())throw new Error('Configure valid Verified and Not Verified roles, plus text-based rules and verification channels first.');
 if(verified.id===unverified.id||verified.id===guild.roles.everyone.id||unverified.id===guild.roles.everyone.id)throw new Error('Choose two different normal member roles.');
 const changes=[];
 for(const c of [...guild.channels.cache.values()].filter(isRelevant)){
  const kind=(c.id===rules.id||c.id===verify.id)?'entry':classify(c); if(kind==='staff')continue;
  const current=id=>c.permissionOverwrites.cache.get(id); const e=current(guild.roles.everyone.id),v=current(verified.id),u=current(unverified.id);
  const allow=(o)=>new PermissionsBitField(o?.allow.bitfield??0n),deny=(o)=>new PermissionsBitField(o?.deny.bitfield??0n);
  const entry=kind==='entry';
  const overwriteMap=new Map(c.permissionOverwrites.cache.map(o=>[o.id,{id:o.id,type:o.type,allow:o.allow.bitfield,deny:o.deny.bitfield}]));
  const setView=(id,visible)=>{const prior=overwriteMap.get(id)||{id,type:0,allow:0n,deny:0n};const a=new PermissionsBitField(prior.allow),d=new PermissionsBitField(prior.deny);if(visible){a.add(VIEW);d.remove(VIEW);}else{a.remove(VIEW);d.add(VIEW);}overwriteMap.set(id,{...prior,allow:a.bitfield,deny:d.bitfield});};
  setView(guild.roles.everyone.id,entry);
  setView(verified.id,true);
  setView(unverified.id,entry);
  const overwrites=[...overwriteMap.values()].map(o=>({id:o.id,type:o.type,allow:o.allow,deny:o.deny}));
  changes.push({channel:c,before:snapshot(c),overwrites,kind});
 } return changes;
}
export async function applyPermissionPlan(changes,reason){const done=[];try{for(const x of changes){await x.channel.permissionOverwrites.set(x.overwrites,reason);done.push({channelId:x.channel.id,before:x.before,channel:x.channel});}return done.map(({channelId,before})=>({channelId,before}));}catch(error){const rollbackErrors=[];for(const x of done.reverse()){try{await x.channel.permissionOverwrites.set(x.before.map(o=>({id:o.id,type:o.type,allow:BigInt(o.allow),deny:BigInt(o.deny)})),'Rollback after incomplete VANTA permission update');}catch(rollbackError){rollbackErrors.push({channelId:x.channelId,error:rollbackError.message});}}if(rollbackErrors.length)throw new Error('Permission update failed and rollback was incomplete. Check the affected channels manually: '+rollbackErrors.map(x=>x.channelId).join(', '),{cause:error});throw new Error('Permission update failed. Changes already applied were rolled back.',{cause:error});}}
export async function restorePermissionSnapshot(guild,snapshot,reason){const restored=[];for(const x of snapshot){const c=await guild.channels.fetch(x.channelId).catch(()=>null);if(!c)continue;await c.permissionOverwrites.set(x.before.map(o=>({id:o.id,type:o.type,allow:BigInt(o.allow),deny:BigInt(o.deny)})),reason);restored.push(c.id);}return restored;}