export function normalizeChannelName(name){
 return String(name||'').toLowerCase().trim().replace(/[^a-z0-9-_ ]/g,'').replace(/\s+/g,'-').replace(/-+/g,'-').slice(0,85)||'new-channel';
}
export function styleChannelName(name,emoji=''){
 const clean=normalizeChannelName(name);
 return (emoji?emoji+'・':'')+clean;
}
export function formatCategoryName(name,emoji=''){
 const clean=String(name||'').trim().replace(/\s+/g,' ').slice(0,80);
 return ('━━ '+(emoji?emoji+' ':'')+clean.toUpperCase()+' ━━').slice(0,100);
}
export function isYoungAccount(createdTimestamp,now=Date.now(),minimumAgeHours=24){
 return minimumAgeHours>0 && now-createdTimestamp<minimumAgeHours*3600000;
}
