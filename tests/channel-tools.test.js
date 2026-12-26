import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeChannelName, styleChannelName, formatCategoryName, isYoungAccount } from '../src/lib/channel-tools.js';

test('channel names are normalized for Discord text channels',()=>{
 assert.equal(normalizeChannelName('General Chat!'),'general-chat');
 assert.equal(normalizeChannelName('  TWO   words  '),'two-words');
 assert.equal(normalizeChannelName('🔥'),'new-channel');
});
test('channel styling adds an emoji prefix and category separators',()=>{
 assert.equal(styleChannelName('general','💬'),'💬・general');
 assert.equal(formatCategoryName('community','🌐'),'━━ 🌐 COMMUNITY ━━');
});
test('young account detection respects configured age and disabled mode',()=>{
 const now=100000000;
 assert.equal(isYoungAccount(now-3600000,now,24),true);
 assert.equal(isYoungAccount(now-30*3600000,now,24),false);
 assert.equal(isYoungAccount(now-1000,now,0),false);
});
