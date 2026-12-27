import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const file=fileURLToPath(new URL('../../data/store.json',import.meta.url));
const temp=fileURLToPath(new URL('../../data/store.tmp',import.meta.url));
const emptyState=()=>({warnings:{},cases:[],settings:{},economy:{},xp:{},reminders:[],giveaways:[],birthdays:{},birthdayAnnouncements:{}});
let state=emptyState();
let writeQueue=Promise.resolve();
export async function loadStore(){await mkdir(dirname(file),{recursive:true});try{const loaded=JSON.parse(await readFile(file,'utf8'));if(!loaded||typeof loaded!=='object'||Array.isArray(loaded))throw new Error('The VANTA data file must contain a JSON object.');state={...emptyState(),...loaded};}catch(e){if(e.code!=='ENOENT')throw new Error('Could not load data/store.json. Back up the file and repair its JSON before restarting VANTA.',{cause:e});}for(const k of ['warnings','cases','settings','economy','xp','reminders','giveaways','birthdays','birthdayAnnouncements']){const expected=['cases','reminders','giveaways'].includes(k)?[]:{};if(state[k]===null||typeof state[k]!=='object'||Array.isArray(state[k])!==Array.isArray(expected))state[k]=expected;}await saveStore();}
export function getWarnings(g,u){return state.warnings[g+':'+u]??[];}
export async function addWarning(e){const k=e.guildId+':'+e.userId;state.warnings[k]??=[];state.warnings[k].push(e);state.cases.push({...e,type:'WARN'});await saveStore();return state.warnings[k].length;}
export async function clearWarnings(g,u){const k=g+':'+u,n=state.warnings[k]?.length??0;delete state.warnings[k];await saveStore();return n;}
export async function addCase(e){state.cases.push(e);await saveStore();}
export function getCases(g,u){return state.cases.filter(x=>x.guildId===g&&(!u||x.userId===u));}
export function getGuildSettings(g){
 const defaults={automod:{enabled:false,blockInvites:false,maxMentions:5,maxMessages:6,windowSeconds:8,blockedWords:[]},leveling:{minXp:15,maxXp:25,cooldownSeconds:60,rewards:[]},raidProtection:{enabled:true,threshold:8,windowSeconds:20,minimumAccountAgeHours:24},selfRoles:[],logChannelId:null,welcomeChannelId:null,suggestionsChannelId:null,autoroleRoleId:null,birthdayChannelId:null,verificationChannelId:null,verificationRoleId:null,verifiedRoleId:null,unverifiedRoleId:null,rulesChannelId:null,verifyChannelId:null,memberRoleId:null,staffRoleId:null,tempVoiceJoinChannelId:null,tempVoiceCategoryId:null,tempVoicePrefix:'➕・',tempVoiceChannelIds:[],pendingPermissionPlan:null,permissionPlanCreatedAt:null,lastPermissionSnapshot:null,permissionAppliedAt:null,welcomeMessage:'Welcome {user} to **{server}**!'};
 const existing=state.settings[g]??{};
 state.settings[g]={...defaults,...existing,automod:{...defaults.automod,...(existing.automod??{})},leveling:{...defaults.leveling,...(existing.leveling??{})},raidProtection:{...defaults.raidProtection,...(existing.raidProtection??{})}};
 if(!Array.isArray(state.settings[g].leveling.rewards))state.settings[g].leveling.rewards=[];
 if(!Array.isArray(state.settings[g].tempVoiceChannelIds))state.settings[g].tempVoiceChannelIds=[];
 if(!Array.isArray(state.settings[g].selfRoles))state.settings[g].selfRoles=[];
 if(!Array.isArray(state.settings[g].automod.blockedWords))state.settings[g].automod.blockedWords=[];
 return state.settings[g];
}
export async function updateGuildSettings(g,p){const c=getGuildSettings(g);state.settings[g]={...c,...p,automod:{...c.automod,...(p.automod??{})},leveling:{...c.leveling,...(p.leveling??{})},raidProtection:{...c.raidProtection,...(p.raidProtection??{})}};await saveStore();return state.settings[g];}
function account(g,u){const k=g+':'+u;state.economy[k]??={coins:100,inventory:{},lastDaily:0,lastWork:0,pet:null};return state.economy[k];}
export function getAccount(g,u){return account(g,u);}
export async function changeCoins(g,u,n){const a=account(g,u);if(!Number.isSafeInteger(n)||a.coins+n<0)throw new Error('Insufficient funds or invalid amount.');a.coins+=n;await saveStore();return a.coins;}
export async function claimTimedReward(g,u,field,cooldownMs,amount){if(!['lastDaily','lastWork'].includes(field)||!Number.isSafeInteger(cooldownMs)||cooldownMs<1||!Number.isSafeInteger(amount)||amount<1)throw new Error('Invalid reward configuration.');const a=account(g,u),now=Date.now(),remaining=cooldownMs-(now-(a[field]||0));if(remaining>0)return {claimed:false,remaining};a[field]=now;a.coins+=amount;await saveStore();return {claimed:true,amount,balance:a.coins};}
export async function purchaseItem(g,u,id,price){if(typeof id!=='string'||!id||!Number.isSafeInteger(price)||price<0)throw new Error('Invalid shop item.');const a=account(g,u);if(a.coins<price)throw new Error('Insufficient funds.');a.coins-=price;a.inventory[id]=(a.inventory[id]??0)+1;await saveStore();return {balance:a.coins,count:a.inventory[id]};}
export async function transferCoins(g,from,to,n){if(from===to||!Number.isSafeInteger(n)||n<1)throw new Error('Invalid transfer.');const a=account(g,from),b=account(g,to);if(a.coins<n)throw new Error('Insufficient funds.');a.coins-=n;b.coins+=n;await saveStore();}
export async function addItem(g,u,id,n=1){const a=account(g,u);a.inventory[id]=(a.inventory[id]??0)+n;await saveStore();}
export async function setPet(g,u,pet){account(g,u).pet=pet;await saveStore();}
export function getXp(g,u){return state.xp[g+':'+u]??{xp:0,level:0};}
export async function addXp(g,u,n){const k=g+':'+u,c=getXp(g,u);c.xp+=n;const level=Math.floor(Math.sqrt(c.xp/100)),gained=level>c.level;c.level=level;state.xp[k]=c;await saveStore();return {...c,gained};}
export async function addReminder(e){state.reminders.push(e);await saveStore();}
export function getDueReminders(now=Date.now()){return state.reminders.filter(r=>r.dueAt<=now);}
export async function removeReminder(id){state.reminders=state.reminders.filter(r=>r.id!==id);await saveStore();}
export async function createGiveaway(e){state.giveaways.push(e);await saveStore();}
export function getGiveaways(g){return state.giveaways.filter(x=>x.guildId===g&&!x.ended);}
export async function endGiveaway(id,winner){const g=state.giveaways.find(x=>x.id===id);if(!g||g.ended)return null;g.ended=true;g.winnerId=winner;await saveStore();return g;}
export async function setBirthday(g,u,date){state.birthdays[g+':'+u]=date;await saveStore();}
export function getBirthdaysToday(monthDay){return Object.entries(state.birthdays).filter(([,date])=>date===monthDay).map(([key])=>{const [guildId,userId]=key.split(':');return {guildId,userId};});}
export function hasBirthdayAnnounced(g,u,dateKey){return state.birthdayAnnouncements[g+':'+u]===dateKey;}
export async function markBirthdayAnnounced(g,u,dateKey){state.birthdayAnnouncements[g+':'+u]=dateKey;await saveStore();}
async function saveStore(){writeQueue=writeQueue.catch(()=>{}).then(async()=>{await mkdir(dirname(file),{recursive:true});await writeFile(temp,JSON.stringify(state,null,2),'utf8');await rename(temp,file);});return writeQueue;}
