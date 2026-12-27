const NAME_EMOJIS = [
  [/(^|\\s)(red)(\\s|$)/i, '🔴'],
  [/(^|\\s)(blue)(\\s|$)/i, '🔵'],
  [/(^|\\s)(green)(\\s|$)/i, '🟢'],
  [/(^|\\s)(yellow)(\\s|$)/i, '🟡'],
  [/(^|\\s)(purple)(\\s|$)/i, '🟣'],
  [/(^|\\s)(orange)(\\s|$)/i, '🟠'],
  [/(^|\\s)(pink)(\\s|$)/i, '🩷'],
  [/(^|\\s)(black)(\\s|$)/i, '⚫'],
  [/(^|\\s)(white)(\\s|$)/i, '⚪'],
  [/(^|\\s)(pc|computer|computers)(\\s|$)/i, '🖥️'],
  [/(^|\\s)(console|playstation|xbox|nintendo)(\\s|$)/i, '🎮'],
  [/(^|\\s)(gaming|games)(\\s|$)/i, '🎮'],
  [/(^|\\s)(voice|vc|lounge)(\\s|$)/i, '🔊'],
  [/(^|\\s)(chat|general|talk)(\\s|$)/i, '💬'],
  [/(^|\\s)(rules|guidelines)(\\s|$)/i, '📜'],
  [/(^|\\s)(welcome|start-here)(\\s|$)/i, '👋'],
  [/(^|\\s)(announcement|announcements|news)(\\s|$)/i, '📢'],
  [/(^|\\s)(staff|moderator|moderation)(\\s|$)/i, '🛡️'],
  [/(^|\\s)(log|logs)(\\s|$)/i, '📋'],
  [/(^|\\s)(support|help)(\\s|$)/i, '🆘'],
  [/(^|\\s)(ticket|tickets)(\\s|$)/i, '🎫'],
  [/(^|\\s)(music|song)(\\s|$)/i, '🎵'],
  [/(^|\\s)(photo|photos|picture|pictures|media)(\\s|$)/i, '🖼️'],
  [/(^|\\s)(clip|clips|video|videos)(\\s|$)/i, '🎬'],
  [/(^|\\s)(meme|memes)(\\s|$)/i, '😂'],
  [/(^|\\s)(bot|bots)(\\s|$)/i, '🤖'],
  [/(^|\\s)(role|roles)(\\s|$)/i, '🏷️'],
  [/(^|\\s)(event|events)(\\s|$)/i, '📅'],
  [/(^|\\s)(poll|polls|vote)(\\s|$)/i, '🗳️'],
  [/(^|\\s)(suggestion|suggestions)(\\s|$)/i, '💡'],
  [/(^|\\s)(info|information)(\\s|$)/i, '📌']
];

export function getNameEmoji(name) {
  const text = String(name || '').toLowerCase().replace(/[_-]+/g, ' ');
  return NAME_EMOJIS.find(([pattern]) => pattern.test(text))?.[1] || '📁';
}
export function normalizeChannelName(name){
 return String(name||'').toLowerCase().trim().replace(/[^a-z0-9-_ ]/g,'').replace(/\\s+/g,'-').replace(/-+/g,'-').slice(0,85)||'new-channel';
}
export function styleChannelName(name,emoji=''){
 const clean=normalizeChannelName(name);
 return (emoji||getNameEmoji(name))+'・'+clean;
}
export function formatCategoryName(name,emoji=''){
 const clean=String(name||'').trim().replace(/\\s+/g,' ').slice(0,80);
 return ('━━ '+(emoji||getNameEmoji(name))+' '+clean.toUpperCase()+' ━━').slice(0,100);
}
export function isYoungAccount(createdTimestamp,now=Date.now(),minimumAgeHours=24){
 return minimumAgeHours>0 && now-createdTimestamp<minimumAgeHours*3600000;
}
