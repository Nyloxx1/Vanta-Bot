import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeChannelName, styleChannelName, formatCategoryName, isYoungAccount, getNameEmoji } from '../src/lib/channel-tools.js';

test('channel names are normalized for Discord text channels',()=>{
 assert.equal(normalizeChannelName('General Chat!'),'general-chat');
 assert.equal(normalizeChannelName('  TWO   words  '),'two-words');
 assert.equal(normalizeChannelName('🔥'),'new-channel');
});
test('channel styling adds a custom emoji or infers one from the name',()=>{
 assert.equal(styleChannelName('general','💬'),'💬・general');
 assert.equal(styleChannelName('red'),'🔴・red');
 assert.equal(styleChannelName('PC Gaming'),'🖥️・pc-gaming');
 assert.equal(formatCategoryName('community','🌐'),'━━ 🌐 COMMUNITY ━━');
 assert.equal(formatCategoryName('red'),'━━ 🔴 RED ━━');
});
test('emoji matching uses whole words and sensible defaults',()=>{
 assert.equal(getNameEmoji('pc'),'🖥️');
 assert.equal(getNameEmoji('red-team'),'🔴');
 assert.equal(getNameEmoji('credit'),'📁');
 assert.equal(getNameEmoji('voice-chat'),'🔊');
});
test('young account detection respects configured age and disabled mode',()=>{
 const now=100000000;
 assert.equal(isYoungAccount(now-3600000,now,24),true);
 assert.equal(isYoungAccount(now-30*3600000,now,24),false);
 assert.equal(isYoungAccount(now-1000,now,0),false);
});
