import { readFile } from 'node:fs/promises';
import crypto from 'node:crypto';
import { createLedgerEntry, getLedgerHistory } from './economy-ledger.js';
import { QUESTS, getQuestPeriodKey, questProgressKey, advanceQuestProgress } from './quest-system.js';
import { validateReputationGive, getReputationCooldown, countReputation, buildReputationLeaderboard } from './reputation-system.js';
import { validateSeason, isSeasonActive, buildSeasonLeaderboard, SEASON_REWARD_TIERS } from './season-system.js';
import { validateTeamDetails, validateTournamentSize, buildTournamentBracket, reportMatchResult, confirmMatchResult } from './gaming-system.js';
import { isLfgExpired } from './lfg.js';
import { validateEventDetails, joinEventState, leaveEventState, markEventAttendanceState } from './event-system.js';
import { validateAutomationWorkflow, MAX_AUTOMATIONS_PER_GUILD, MAX_AUTOMATION_RUNS_PER_GUILD_HOUR, AUTOMATION_COOLDOWN_MS } from './automation-system.js';
import { DEFAULT_ANALYTICS_RETENTION_DAYS, validateAnalyticsRetention, getUtcDay } from './analytics-system.js';
import { fileURLToPath } from 'node:url';
import { getDatabase } from '../infrastructure/database/connection.js';
import { runMigrations } from '../infrastructure/database/migrate.js';
import { getSettingDefinition, parseSettingValue } from '../core/module-registry/settings.js';
import { softDeleteModeratorNote } from './moderation-records.js';

const legacyFile = process.env.LEGACY_STORE_PATH || fileURLToPath(new URL('../../data/store.json', import.meta.url));
const emptyState = () => ({
  warnings: {}, cases: [], settings: {}, economy: {}, xp: {},
  reminders: [], giveaways: [], birthdays: {}, birthdayAnnouncements: {}, appeals: [], lfgPosts: [], auditEvents: [], moderatorNotes: [], modmailThreads: [], applications: [], confessions: [], starboardEntries: [], memberMilestones: [], socialPosts: [], socialReports: [], customCommands: [], marketplaceListings: [], profiles: {}, economyLedger: [], questProgress: {}, reputationEntries: [], reputationPrivacy: {}, reputationModerationLog: [], achievementStats: {}, seasons: {}, seasonalXp: {}, seasonalClaims: {}, teams: [], tournaments: [], scrims: [], communityEvents: [], automationWorkflows: [], automationRuns: [], inviteTracking: {}, aiUsage: {},
});
const collectionNames = ['warnings', 'cases', 'settings', 'economy', 'xp', 'reminders', 'giveaways', 'birthdays', 'birthdayAnnouncements', 'appeals', 'lfgPosts', 'auditEvents', 'moderatorNotes', 'modmailThreads', 'applications', 'confessions', 'starboardEntries', 'memberMilestones', 'socialPosts', 'socialReports', 'customCommands', 'marketplaceListings', 'profiles', 'economyLedger', 'questProgress', 'reputationEntries', 'reputationPrivacy', 'reputationModerationLog', 'achievementStats', 'seasons', 'seasonalXp', 'seasonalClaims', 'teams', 'tournaments', 'scrims', 'communityEvents', 'automationWorkflows', 'automationRuns', 'inviteTracking', 'aiUsage'];
let state = emptyState();
let db;
let writeQueue = Promise.resolve();

function normalizeState(loaded) {
  if (!loaded || typeof loaded !== 'object' || Array.isArray(loaded)) {
    throw new Error('The VANTA data file must contain a JSON object.');
  }
  const normalized = { ...emptyState(), ...loaded };
  for (const key of collectionNames) {
    const expectedArray = ['cases', 'reminders', 'giveaways', 'appeals', 'lfgPosts', 'auditEvents', 'moderatorNotes', 'modmailThreads', 'applications', 'confessions', 'starboardEntries', 'memberMilestones', 'socialPosts', 'socialReports', 'customCommands', 'marketplaceListings', 'economyLedger', 'reputationEntries', 'reputationModerationLog', 'teams', 'tournaments', 'scrims', 'communityEvents', 'automationWorkflows', 'automationRuns'].includes(key);
    if (normalized[key] === null || typeof normalized[key] !== 'object' || Array.isArray(normalized[key]) !== expectedArray) {
      normalized[key] = expectedArray ? [] : {};
    }
  }
  return normalized;
}

export async function loadStore() {
  db = getDatabase();
  const migrations = await runMigrations(db);
  const stored = db.prepare('SELECT state_json FROM app_state WHERE id = 1').get();

  let source = 'sqlite';
  if (stored) {
    try {
      state = normalizeState(JSON.parse(stored.state_json));
    } catch (error) {
      throw new Error('Could not read the VANTA SQLite state. The database was left untouched; restore a verified backup before restarting.', { cause: error });
    }
  } else {
    let legacy;
    try {
      legacy = JSON.parse(await readFile(legacyFile, 'utf8'));
      source = 'json-imported';
    } catch (error) {
      if (error.code === 'ENOENT') {
        legacy = emptyState();
        source = 'fresh';
      } else {
        throw new Error('Could not import data/store.json. The original file was not changed. Repair or restore it before restarting VANTA.', { cause: error });
      }
    }
    state = normalizeState(legacy);
    await saveStore();
  }

  // Keep the normalized guild settings queryable while the remaining legacy
  // domains are moved into dedicated repositories in later migrations.
  await saveStore();
  const counts = Object.fromEntries(collectionNames.map((key) => [key, Array.isArray(state[key]) ? state[key].length : Object.keys(state[key]).length]));
  return { source, migrations, counts };
}

export function getWarnings(guildId, userId) {
  return state.warnings[guildId + ':' + userId] ?? [];
}

export async function addWarning(entry) {
  const key = entry.guildId + ':' + entry.userId;
  state.warnings[key] ??= [];
  state.warnings[key].push(entry);
  state.cases.push({ ...entry, caseId: 'CASE-' + crypto.randomUUID().slice(0, 8).toUpperCase(), type: 'WARN' });
  await saveStore();
  return state.warnings[key].length;
}

export async function clearWarnings(guildId, userId) {
  const key = guildId + ':' + userId;
  const count = state.warnings[key]?.length ?? 0;
  delete state.warnings[key];
  await saveStore();
  return count;
}

export async function addCase(entry) {
  const saved = { ...entry, caseId: entry.caseId || 'CASE-' + crypto.randomUUID().slice(0, 8).toUpperCase() };
  state.cases.push(saved);
  await saveStore();
  return saved;
}

export async function addModeratorNote(entry) {
  if (!entry?.guildId || !entry?.userId || !entry?.moderatorId || typeof entry.note !== 'string' || !entry.note.trim() || entry.note.trim().length > 1000) {
    throw new Error('A moderator note needs a guild, member, moderator and 1–1000 characters of text.');
  }
  const note = { id: 'NOTE-' + crypto.randomUUID().slice(0, 8).toUpperCase(), guildId: entry.guildId, userId: entry.userId, moderatorId: entry.moderatorId, note: entry.note.trim(), createdAt: new Date().toISOString() };
  state.moderatorNotes.push(note);
  await saveStore();
  return note;
}

export function getModeratorNotes(guildId, userId) {
  return state.moderatorNotes.filter(note => note.guildId === guildId && note.userId === userId && !note.deletedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function removeModeratorNote(guildId, noteId, actorId, canManageGuild = false) {
  if (!guildId || !noteId || !actorId) throw new Error('A guild, note reference and moderator are required.');
  const note = state.moderatorNotes.find(item => item.guildId === guildId && item.id.toUpperCase() === String(noteId).toUpperCase());
  const result = softDeleteModeratorNote(note, actorId, canManageGuild);
  if (result.error) return result;
  await saveStore();
  return result;
}

export async function createModmailThread(entry) {
  if (!entry?.guildId || !entry?.channelId || !entry?.userId) throw new Error('A modmail thread needs a guild, channel and member.');
  const existing = getOpenModmailThread(entry.guildId, entry.userId);
  if (existing) return { error: 'already-open', thread: existing };
  const thread = { id: 'MOD-' + crypto.randomUUID().slice(0, 8).toUpperCase(), guildId: entry.guildId, channelId: entry.channelId, userId: entry.userId, reason: typeof entry.reason === 'string' ? entry.reason.trim().slice(0, 500) : '', status: 'open', createdAt: new Date().toISOString(), closedAt: null, closedBy: null };
  state.modmailThreads.push(thread);
  await saveStore();
  return { thread };
}

export function getOpenModmailThread(guildId, userId) {
  return state.modmailThreads.find(thread => thread.guildId === guildId && thread.userId === userId && thread.status === 'open') ?? null;
}

export function getModmailThreadByChannel(guildId, channelId) {
  return state.modmailThreads.find(thread => thread.guildId === guildId && thread.channelId === channelId) ?? null;
}

export async function closeModmailThread(guildId, channelId, actorId) {
  const thread = getModmailThreadByChannel(guildId, channelId);
  if (!thread || thread.status !== 'open') return { error: 'not-open' };
  thread.status = 'closed';
  thread.closedAt = new Date().toISOString();
  thread.closedBy = actorId;
  await saveStore();
  return { thread };
}


export async function createApplication(entry) {
  if (!entry?.guildId || !entry?.userId || typeof entry.reason !== 'string' || entry.reason.trim().length < 10 || entry.reason.trim().length > 1200) throw new Error('Invalid application.');
  const existing = state.applications.find(x => x.guildId === entry.guildId && x.userId === entry.userId && x.status === 'pending');
  if (existing && existing.decision !== 'more-info') return { error: 'already-pending', application: existing };
  if (existing && existing.decision === 'more-info') { existing.reason = entry.reason.trim(); existing.extra = typeof entry.extra === 'string' ? entry.extra.trim().slice(0,800) : ''; existing.decision = null; existing.note = ''; existing.submittedAt = new Date().toISOString(); existing.reviewedAt = null; existing.reviewerId = null; existing.revision = (existing.revision || 1) + 1; await saveStore(); return { application: existing, updated: true }; }
  const application = { id:'APP-'+crypto.randomUUID().slice(0,8).toUpperCase(), guildId:entry.guildId, userId:entry.userId, reason:entry.reason.trim(), extra:typeof entry.extra==='string'?entry.extra.trim().slice(0,800):'', status:'pending', revision:1, submittedAt:new Date().toISOString(), reviewedAt:null, reviewerId:null, decision:null, note:'' };
  state.applications.push(application); await saveStore(); return { application };
}
export function getApplications(guildId,status=null) { return state.applications.filter(x=>x.guildId===guildId&&(!status||x.status===status)).sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt)); }
export async function decideApplication(guildId,id,reviewerId,decision,note='',expectedRevision=null) {
  if(!['approved','denied','more-info'].includes(decision)) throw new Error('Invalid application decision.');
  const item=state.applications.find(x=>x.guildId===guildId&&x.id.toLowerCase()===String(id).toLowerCase());
  if(!item)return {error:'not-found'}; if(expectedRevision!==null&&(item.revision??1)!==expectedRevision)return {error:'stale',application:item}; if(item.status!=='pending')return {error:'already-reviewed',application:item};
  item.status=decision==='more-info'?'pending':decision;item.decision=decision;item.reviewedAt=new Date().toISOString();item.reviewerId=reviewerId;item.note=String(note).slice(0,500);await saveStore();return {application:item};
}
export async function createConfession(entry) {
  if(!entry?.guildId||!entry?.userId||typeof entry.content!=='string'||entry.content.trim().length<5||entry.content.trim().length>1500)throw new Error('Invalid confession.');
  const confession={id:'CONF-'+crypto.randomUUID().slice(0,8).toUpperCase(),guildId:entry.guildId,userId:entry.userId,content:entry.content.trim(),status:'pending',submittedAt:new Date().toISOString(),reviewedAt:null,reviewerId:null};
  state.confessions.push(confession);await saveStore();return {confession};
}
export async function reviewConfession(guildId,id,reviewerId,decision) {
  if(!['publishing','rejected'].includes(decision))throw new Error('Invalid confession decision.');
  const item=state.confessions.find(x=>x.guildId===guildId&&x.id.toLowerCase()===String(id).toLowerCase());
  if(!item)return {error:'not-found'};
  if(item.status!=='pending')return {error:'already-reviewed',confession:item};
  item.status=decision;
  item.reviewerId=reviewerId;
  item.reviewedAt=decision==='rejected'?new Date().toISOString():null;
  await saveStore();
  return {confession:item};
}
export async function completeConfessionReview(guildId,id,status) {
  if(!['published','pending'].includes(status))throw new Error('Invalid final confession state.');
  const item=state.confessions.find(x=>x.guildId===guildId&&x.id.toLowerCase()===String(id).toLowerCase());
  if(!item||item.status!=='publishing')return {error:'not-publishing'};
  item.status=status;
  item.reviewedAt=status==='published'?new Date().toISOString():null;
  if(status==='pending')item.reviewerId=null;
  await saveStore();
  return {confession:item};
}


export function getStarboardEntry(guildId, sourceMessageId) {
  return state.starboardEntries.find(entry => entry.guildId === guildId && entry.sourceMessageId === sourceMessageId) ?? null;
}

export async function saveStarboardEntry(entry) {
  if (!entry?.guildId || !entry?.sourceMessageId || !entry?.sourceChannelId || !entry?.starboardChannelId || !entry?.starboardMessageId) {
    throw new Error('A starboard entry needs guild, source and destination message details.');
  }
  const existing = getStarboardEntry(entry.guildId, entry.sourceMessageId);
  if (existing) Object.assign(existing, entry, { updatedAt: new Date().toISOString() });
  else state.starboardEntries.push({ ...entry, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  await saveStore();
  return getStarboardEntry(entry.guildId, entry.sourceMessageId);
}

export async function createMarketplaceListing({ guildId, sellerId, itemId, quantity, price }) {
  if (!guildId || !sellerId || typeof itemId !== 'string' || !/^[a-z0-9_-]{2,40}$/.test(itemId)
    || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100
    || !Number.isSafeInteger(price) || price < 1 || price > 1000000) {
    throw new Error('Marketplace listing details are invalid.');
  }
  const seller = account(guildId, sellerId);
  const owned = Number(seller.inventory[itemId]) || 0;
  if (owned < quantity) return { error: 'insufficient-items', owned };
  seller.inventory[itemId] = owned - quantity;
  if (seller.inventory[itemId] === 0) delete seller.inventory[itemId];
  const listing = {
    id: 'MKT-' + crypto.randomUUID().slice(0, 6).toUpperCase(),
    guildId, sellerId, itemId, quantity, price,
    status: 'active', createdAt: new Date().toISOString(),
    buyerId: null, soldAt: null, cancelledAt: null,
  };
  state.marketplaceListings.push(listing);
  await saveStore();
  return { listing: { ...listing } };
}

export function getMarketplaceListings(guildId, limit = 20) {
  const safeLimit = Math.max(1, Math.min(50, Number.isInteger(limit) ? limit : 20));
  return state.marketplaceListings.filter(item => item.guildId === guildId && item.status === 'active')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, safeLimit).map(item => ({ ...item }));
}

export function getMarketplaceListing(guildId, listingId) {
  const item = state.marketplaceListings.find(entry => entry.guildId === guildId && entry.id.toLowerCase() === String(listingId).toLowerCase());
  return item ? { ...item } : null;
}

export async function buyMarketplaceListing(guildId, listingId, buyerId) {
  const listing = state.marketplaceListings.find(item => item.guildId === guildId && item.id.toLowerCase() === String(listingId).toLowerCase());
  if (!listing || listing.status !== 'active') return { error: 'not-available' };
  if (listing.sellerId === buyerId) return { error: 'own-listing' };
  const buyer = account(guildId, buyerId), seller = account(guildId, listing.sellerId);
  if (buyer.coins < listing.price) return { error: 'insufficient-funds' };
  const sellerBalance = seller.coins + listing.price;
  const buyerQuantity = (Number(buyer.inventory[listing.itemId]) || 0) + listing.quantity;
  if (!Number.isSafeInteger(sellerBalance) || !Number.isSafeInteger(buyerQuantity)) return { error: 'limit-reached' };
  buyer.coins -= listing.price;
  seller.coins = sellerBalance;
  buyer.inventory[listing.itemId] = buyerQuantity;
  listing.status = 'sold'; listing.buyerId = buyerId; listing.soldAt = new Date().toISOString();
  const transactionId = crypto.randomUUID();
  recordEconomyTransaction({ guildId, userId: buyerId, type: 'purchase', amount: listing.price, balance: buyer.coins, counterpartyId: listing.sellerId, transactionId, description: 'Marketplace purchase ' + listing.itemId });
  recordEconomyTransaction({ guildId, userId: listing.sellerId, type: 'credit', amount: listing.price, balance: seller.coins, counterpartyId: buyerId, transactionId, description: 'Marketplace sale ' + listing.itemId });
  await saveStore();
  return { listing: { ...listing }, buyerBalance: buyer.coins, sellerBalance: seller.coins, quantity: buyer.inventory[listing.itemId] };
}

export async function cancelMarketplaceListing(guildId, listingId, actorId) {
  const listing = state.marketplaceListings.find(item => item.guildId === guildId && item.id.toLowerCase() === String(listingId).toLowerCase());
  if (!listing || listing.status !== 'active') return { error: 'not-available' };
  if (listing.sellerId !== actorId) return { error: 'not-owner' };
  const seller = account(guildId, actorId);
  const nextQuantity = (Number(seller.inventory[listing.itemId]) || 0) + listing.quantity;
  if (!Number.isSafeInteger(nextQuantity)) return { error: 'limit-reached' };
  seller.inventory[listing.itemId] = nextQuantity;
  listing.status = 'cancelled'; listing.cancelledAt = new Date().toISOString();
  await saveStore();
  return { listing: { ...listing }, quantity: nextQuantity };
}

export async function createCustomCommand({ guildId, name, response, createdBy }) {
  const { validateCustomCommand } = await import('./custom-commands.js');
  const validation = validateCustomCommand({ name, response });
  if (!guildId || !createdBy || !validation.ok) throw new Error('Custom command name or response is invalid.');
  const normalized = name.toLowerCase();
  const existing = state.customCommands.find(item => item.guildId === guildId && item.name === normalized);
  if (existing) return { error: 'name-taken' };
  if (state.customCommands.filter(item => item.guildId === guildId).length >= 25) return { error: 'limit-reached' };
  const command = { id: 'CC-' + crypto.randomUUID().slice(0, 6).toUpperCase(), guildId, name: normalized, response: response.trim(), createdBy, createdAt: new Date().toISOString() };
  state.customCommands.push(command);
  await saveStore();
  return { command: { ...command } };
}

export function getCustomCommand(guildId, name) {
  const normalized = String(name || '').toLowerCase();
  const command = state.customCommands.find(item => item.guildId === guildId && item.name === normalized);
  return command ? { ...command } : null;
}

export function getCustomCommands(guildId) {
  return state.customCommands.filter(item => item.guildId === guildId).sort((a, b) => a.name.localeCompare(b.name)).map(item => ({ ...item }));
}

export async function deleteCustomCommand(guildId, name) {
  const index = state.customCommands.findIndex(item => item.guildId === guildId && item.name === String(name || '').toLowerCase());
  if (index < 0) return null;
  const [removed] = state.customCommands.splice(index, 1);
  await saveStore();
  return removed;
}

export async function createSocialPost({ guildId, userId, content, channelId }) {
  const text = typeof content === 'string' ? content.trim() : '';
  if (!guildId || !userId || !channelId || text.length < 1 || text.length > 1500) {
    throw new Error('A social post needs a guild, author, channel and 1–1500 characters of text.');
  }
  const post = {
    id: 'SOC-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
    guildId, userId, channelId, content: text, messageId: null,
    status: 'published', reports: 0, createdAt: new Date().toISOString(),
    removedAt: null, removedBy: null,
  };
  state.socialPosts.push(post);
  await saveStore();
  return post;
}

export function getSocialPost(guildId, postId) {
  return state.socialPosts.find(item => item.guildId === guildId && item.id.toLowerCase() === String(postId).toLowerCase()) ?? null;
}

export function getSocialPosts(guildId, limit = 20) {
  const safeLimit = Math.max(1, Math.min(50, Number.isInteger(limit) ? limit : 20));
  return state.socialPosts.filter(item => item.guildId === guildId && item.status === 'published')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, safeLimit);
}

export async function setSocialPostMessage(guildId, postId, messageId) {
  const post = getSocialPost(guildId, postId);
  if (!post || typeof messageId !== 'string' || !messageId) return null;
  post.messageId = messageId;
  await saveStore();
  return post;
}

export async function reportSocialPost(guildId, postId, reporterId) {
  if (!guildId || !reporterId) throw new Error('A social report needs a guild and reporter.');
  const post = getSocialPost(guildId, postId);
  if (!post || post.status !== 'published') return { error: 'not-found' };
  if (post.userId === reporterId) return { error: 'self-report' };
  const duplicate = state.socialReports.some(report => report.guildId === guildId && report.postId === post.id && report.reporterId === reporterId);
  if (duplicate) return { error: 'duplicate', reports: post.reports };
  state.socialReports.push({ guildId, postId: post.id, reporterId, createdAt: new Date().toISOString() });
  post.reports = state.socialReports.filter(report => report.guildId === guildId && report.postId === post.id).length;
  await saveStore();
  return { post, reports: post.reports };
}

export async function removeSocialPost(guildId, postId, moderatorId) {
  const post = getSocialPost(guildId, postId);
  if (!post || post.status !== 'published') return { error: 'not-found' };
  post.status = 'removed';
  post.removedAt = new Date().toISOString();
  post.removedBy = moderatorId;
  await saveStore();
  return { post };
}

export async function recordMemberMilestoneJoin(guildId, userId, joinedAt) {
  if (!guildId || !userId) throw new Error('A member milestone needs a guild and member.');
  const timestamp = new Date(joinedAt).toISOString();
  const existing = state.memberMilestones.find(item => item.guildId === guildId && item.userId === userId);
  if (existing) {
    if (existing.joinedAt !== timestamp) existing.announcedYears = [];
    existing.joinedAt = timestamp;
    existing.announcedYears = Array.isArray(existing.announcedYears) ? existing.announcedYears : [];
    existing.updatedAt = new Date().toISOString();
  } else {
    state.memberMilestones.push({ guildId, userId, joinedAt: timestamp, announcedYears: [], createdAt: new Date().toISOString() });
  }
  await saveStore();
  return state.memberMilestones.find(item => item.guildId === guildId && item.userId === userId);
}

export function getDueMemberAnniversaries(date = new Date()) {
  const now = date instanceof Date ? date : new Date(date);
  if (!Number.isFinite(now.getTime())) throw new Error('A valid anniversary date is required.');
  const month = now.getUTCMonth(), day = now.getUTCDate(), year = now.getUTCFullYear();
  return state.memberMilestones.flatMap(item => {
    const joined = new Date(item.joinedAt);
    if (!Number.isFinite(joined.getTime())) return [];
    const anniversaryDay = joined.getUTCMonth() === 1 && joined.getUTCDate() === 29 && !isLeapYear(year) ? 28 : joined.getUTCDate();
    const years = year - joined.getUTCFullYear();
    if (years < 1 || joined.getUTCMonth() !== month || anniversaryDay !== day) return [];
    if ((item.announcedYears || []).includes(years)) return [];
    return [{ guildId: item.guildId, userId: item.userId, years, joinedAt: item.joinedAt }];
  });
}

export async function markMemberAnniversaryAnnounced(guildId, userId, years) {
  if (!guildId || !userId || !Number.isInteger(years) || years < 1) throw new Error('A valid member anniversary is required.');
  const item = state.memberMilestones.find(entry => entry.guildId === guildId && entry.userId === userId);
  if (!item) return false;
  item.announcedYears = [...new Set([...(item.announcedYears || []), years])].sort((a, b) => a - b);
  item.updatedAt = new Date().toISOString();
  await saveStore();
  return true;
}

export async function removeMemberMilestoneMember(guildId, userId) {
  const before = state.memberMilestones.length;
  state.memberMilestones = state.memberMilestones.filter(item => item.guildId !== guildId || item.userId !== userId);
  if (state.memberMilestones.length === before) return false;
  await saveStore();
  return true;
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function getStarboardEntriesForChannel(guildId, sourceChannelId) {
  return state.starboardEntries.filter(entry => entry.guildId === guildId && entry.sourceChannelId === sourceChannelId).map(entry => ({ ...entry }));
}

export async function removeStarboardEntry(guildId, sourceMessageId) {
  const index = state.starboardEntries.findIndex(entry => entry.guildId === guildId && entry.sourceMessageId === sourceMessageId);
  if (index < 0) return null;
  const [removed] = state.starboardEntries.splice(index, 1);
  await saveStore();
  return removed;
}

export function getCases(guildId, userId) {
  return state.cases.filter((entry) => entry.guildId === guildId && (!userId || entry.userId === userId));
}


export async function createAppeal(entry) {
  const id = 'AP-' + crypto.randomUUID().slice(0, 8).toUpperCase();
  const appeal = { ...entry, id, status: 'pending', submittedAt: new Date().toISOString(), reviewedAt: null, reviewerId: null, decisionNote: null };
  state.appeals.push(appeal);
  await saveStore();
  return appeal;
}
export function getAppeals(guildId, status = null) {
  return state.appeals.filter(item => item.guildId === guildId && (!status || item.status === status));
}
export function getAppeal(guildId, appealId) {
  return state.appeals.find(item => item.guildId === guildId && item.id.toLowerCase() === appealId.toLowerCase()) ?? null;
}
export async function reviewAppeal(guildId, appealId, reviewerId, status, decisionNote) {
  if (!['accepted', 'denied'].includes(status)) throw new Error('Appeal decisions must be accepted or denied.');
  const appeal = getAppeal(guildId, appealId);
  if (!appeal) return { error: 'not-found' };
  if (appeal.status !== 'pending') return { error: 'already-reviewed', appeal };
  appeal.status = status;
  appeal.reviewedAt = new Date().toISOString();
  appeal.reviewerId = reviewerId;
  appeal.decisionNote = decisionNote || '';
  await saveStore();
  return { appeal };
}

export async function createLfgPost(entry) {
  const post = { ...entry, id: 'LFG-' + crypto.randomUUID().slice(0, 8).toUpperCase(), status: 'open', createdAt: new Date().toISOString(), players: [entry.ownerId] };
  state.lfgPosts.push(post);
  const statsKey = entry.guildId + ':' + entry.ownerId;
  const stats = state.achievementStats[statsKey] ?? { messages: 0, lfgCreated: 0, lfgJoined: 0, questsClaimed: 0, reputationReceived: 0 };
  stats.lfgCreated = Math.min(Number.MAX_SAFE_INTEGER, stats.lfgCreated + 1);
  state.achievementStats[statsKey] = stats;
  await saveStore();
  return post;
}
export async function setLfgPostMessage(guildId, id, channelId, messageId) {
  const post = getLfgPost(guildId, id);
  if (!post) return null;
  post.channelId = channelId;
  post.messageId = messageId;
  await saveStore();
  return post;
}
export function getLfgPosts(guildId, openOnly = true) {
  return state.lfgPosts.filter(post => post.guildId === guildId && (!openOnly || (post.status === 'open' && !isLfgExpired(post))));
}
export function getLfgPost(guildId, id) {
  return state.lfgPosts.find(post => post.guildId === guildId && post.id.toLowerCase() === id.toLowerCase()) ?? null;
}
export async function joinLfgPost(guildId, id, userId) {
  const post = getLfgPost(guildId, id);
  if (!post) return { error: 'not-found' };
  if (post.status !== 'open') return { error: 'closed' };
  if (isLfgExpired(post)) { post.status = 'expired'; await saveStore(); return { error: 'expired', post }; }
  if (post.players.includes(userId)) return { error: 'already-joined', post };
  if (post.players.length >= post.slots) return { error: 'full', post };
  post.players.push(userId);
  const statsKey = guildId + ':' + userId;
  const stats = state.achievementStats[statsKey] ?? { messages: 0, lfgCreated: 0, lfgJoined: 0, questsClaimed: 0, reputationReceived: 0 };
  stats.lfgJoined = Math.min(Number.MAX_SAFE_INTEGER, stats.lfgJoined + 1);
  state.achievementStats[statsKey] = stats;
  await saveStore();
  return { post };
}
export async function leaveLfgPost(guildId, id, userId) {
  const post = getLfgPost(guildId, id);
  if (!post) return { error: 'not-found' };
  if (post.status !== 'open') return { error: 'closed' };
  if (!post.players.includes(userId)) return { error: 'not-joined', post };
  if (post.ownerId === userId) {
    post.status = 'closed';
    post.closedAt = new Date().toISOString();
    post.closeReason = 'owner-left';
  } else {
    post.players = post.players.filter(playerId => playerId !== userId);
  }
  await saveStore();
  return { post };
}
export async function closeLfgPost(guildId, id, userId) {
  const post = getLfgPost(guildId, id);
  if (!post) return { error: 'not-found' };
  if (post.status !== 'open') return { error: 'closed', post };
  if (post.ownerId !== userId) return { error: 'not-owner', post };
  post.status = 'closed';
  post.closedAt = new Date().toISOString();
  await saveStore();
  return { post };
}

export function getTeams(guildId) {
  return state.teams.filter(team => team.guildId === guildId && team.status === 'active').map(team => ({ ...team, members: [...team.members] }));
}
export function getTeam(guildId, teamId) {
  const team = state.teams.find(item => item.guildId === guildId && item.id.toLowerCase() === String(teamId).toLowerCase() && item.status === 'active');
  return team ? { ...team, members: [...team.members] } : null;
}
export function getMemberTeam(guildId, userId) {
  const team = state.teams.find(item => item.guildId === guildId && item.status === 'active' && item.members.includes(userId));
  return team ? { ...team, members: [...team.members] } : null;
}
export async function createTeam(entry) {
  if (!entry?.guildId || !entry?.ownerId || !validateTeamDetails(entry.name, entry.tag, entry.maxMembers)) throw new Error('Team details are invalid.');
  if (getMemberTeam(entry.guildId, entry.ownerId)) return { error: 'already-in-team' };
  if (state.teams.some(team => team.guildId === entry.guildId && team.status === 'active' && (team.name.toLowerCase() === entry.name.trim().toLowerCase() || team.tag.toLowerCase() === entry.tag.toLowerCase()))) return { error: 'name-or-tag-taken' };
  const team = { id: 'TEAM-' + crypto.randomUUID().slice(0, 6).toUpperCase(), guildId: entry.guildId, ownerId: entry.ownerId, name: entry.name.trim(), tag: entry.tag.toUpperCase(), maxMembers: entry.maxMembers, description: typeof entry.description === 'string' ? entry.description.trim().slice(0, 200) : '', members: [entry.ownerId], status: 'active', createdAt: new Date().toISOString() };
  state.teams.push(team); await saveStore(); return { team: { ...team, members: [...team.members] } };
}
export async function joinTeam(guildId, teamId, userId) {
  const team = state.teams.find(item => item.guildId === guildId && item.id.toLowerCase() === String(teamId).toLowerCase() && item.status === 'active');
  if (!team) return { error: 'not-found' };
  if (getMemberTeam(guildId, userId)) return { error: 'already-in-team' };
  if (team.members.length >= team.maxMembers) return { error: 'full' };
  team.members.push(userId); await saveStore(); return { team: { ...team, members: [...team.members] } };
}
export async function leaveTeam(guildId, teamId, userId) {
  const team = state.teams.find(item => item.guildId === guildId && item.id.toLowerCase() === String(teamId).toLowerCase() && item.status === 'active');
  if (!team) return { error: 'not-found' };
  if (team.ownerId === userId) return { error: 'owner-must-disband' };
  if (!team.members.includes(userId)) return { error: 'not-member' };
  team.members = team.members.filter(id => id !== userId); await saveStore(); return { team: { ...team, members: [...team.members] } };
}
export async function kickTeamMember(guildId, teamId, ownerId, memberId) {
  const team = state.teams.find(item => item.guildId === guildId && item.id.toLowerCase() === String(teamId).toLowerCase() && item.status === 'active');
  if (!team) return { error: 'not-found' };
  if (team.ownerId !== ownerId) return { error: 'not-owner' };
  if (memberId === ownerId || !team.members.includes(memberId)) return { error: 'not-member' };
  team.members = team.members.filter(id => id !== memberId); await saveStore(); return { team: { ...team, members: [...team.members] } };
}
export async function disbandTeam(guildId, teamId, ownerId) {
  const team = state.teams.find(item => item.guildId === guildId && item.id.toLowerCase() === String(teamId).toLowerCase() && item.status === 'active');
  if (!team) return { error: 'not-found' };
  if (team.ownerId !== ownerId) return { error: 'not-owner' };
  team.status = 'disbanded'; team.disbandedAt = new Date().toISOString(); await saveStore(); return { team: { ...team, members: [...team.members] } };
}

export function getTournaments(guildId, includeFinished = false) {
  return state.tournaments.filter(item => item.guildId === guildId && (includeFinished || !['completed', 'cancelled'].includes(item.status))).map(item => ({ ...item, participants: [...item.participants], matches: item.matches.map(match => ({ ...match, pendingResult: match.pendingResult ? { ...match.pendingResult } : null })) }));
}
export function getTournament(guildId, tournamentId) {
  const item = state.tournaments.find(tournament => tournament.guildId === guildId && tournament.id.toLowerCase() === String(tournamentId).toLowerCase());
  return item ? { ...item, participants: [...item.participants], matches: item.matches.map(match => ({ ...match, pendingResult: match.pendingResult ? { ...match.pendingResult } : null })) } : null;
}
export async function createScrim(entry) {
  const { validateScrimSchedule } = await import('./scrim-system.js');
  const validation = validateScrimSchedule(entry);
  if (!validation.ok || !entry?.guildId || !entry?.ownerId || !entry?.teamId) throw new Error('Scrim details are invalid. Check the game, format and future start time.');
  const team = getTeam(entry.guildId, entry.teamId);
  if (!team || team.ownerId !== entry.ownerId) return { error: 'team-owner-required' };
  const active = state.scrims.some(item => item.guildId === entry.guildId && item.status === 'open' && item.hostTeamId === team.id || item.guildId === entry.guildId && item.status === 'scheduled' && (item.hostTeamId === team.id || item.opponentTeamId === team.id));
  if (active) return { error: 'team-busy' };
  const scrim = {
    id: 'SCR-' + crypto.randomUUID().slice(0, 6).toUpperCase(),
    guildId: entry.guildId, ownerId: entry.ownerId, hostTeamId: team.id,
    game: entry.game.trim(), startsAt: entry.startsAt, format: entry.format,
    channelId: entry.channelId || null, messageId: null,
    opponentTeamId: null, status: 'open', pendingResult: null, winnerTeamId: null,
    createdAt: new Date().toISOString(), acceptedAt: null, completedAt: null,
  };
  state.scrims.push(scrim); await saveStore(); return { ...scrim };
}

export function getScrims(guildId, status = null) {
  return state.scrims.filter(item => item.guildId === guildId && (!status || item.status === status))
    .sort((a, b) => a.startsAt - b.startsAt).map(item => ({ ...item, pendingResult: item.pendingResult ? { ...item.pendingResult } : null }));
}

export function getScrim(guildId, scrimId) {
  const item = state.scrims.find(entry => entry.guildId === guildId && entry.id.toLowerCase() === String(scrimId).toLowerCase());
  return item ? { ...item, pendingResult: item.pendingResult ? { ...item.pendingResult } : null } : null;
}

export async function setScrimMessage(guildId, scrimId, messageId) {
  const item = state.scrims.find(entry => entry.guildId === guildId && entry.id.toLowerCase() === String(scrimId).toLowerCase());
  if (!item || typeof messageId !== 'string' || !messageId) return null;
  item.messageId = messageId; await saveStore(); return getScrim(guildId, scrimId);
}

export async function acceptScrim(guildId, scrimId, teamId, actorId) {
  const item = state.scrims.find(entry => entry.guildId === guildId && entry.id.toLowerCase() === String(scrimId).toLowerCase());
  if (!item) return { error: 'not-found' };
  if (item.status !== 'open') return { error: 'not-open' };
  const team = getTeam(guildId, teamId);
  if (!team || team.ownerId !== actorId) return { error: 'team-owner-required' };
  if (team.id === item.hostTeamId) return { error: 'same-team' };
  const busy = state.scrims.some(entry => entry.guildId === guildId && entry.id !== item.id && ['open', 'scheduled'].includes(entry.status) && (entry.hostTeamId === team.id || entry.opponentTeamId === team.id));
  if (busy) return { error: 'team-busy' };
  item.opponentTeamId = team.id; item.status = 'scheduled'; item.acceptedAt = new Date().toISOString();
  await saveStore(); return { scrim: getScrim(guildId, scrimId) };
}

export async function cancelScrim(guildId, scrimId, actorId, canModerate = false) {
  const item = state.scrims.find(entry => entry.guildId === guildId && entry.id.toLowerCase() === String(scrimId).toLowerCase());
  if (!item) return { error: 'not-found' };
  if (!['open', 'scheduled'].includes(item.status)) return { error: 'not-cancellable' };
  if (!canModerate && item.ownerId !== actorId) return { error: 'not-owner' };
  item.status = 'cancelled'; item.cancelledAt = new Date().toISOString(); item.cancelledBy = actorId;
  await saveStore(); return { scrim: getScrim(guildId, scrimId) };
}

export async function reportScrimResult(guildId, scrimId, reporterId, winnerTeamId) {
  const item = state.scrims.find(entry => entry.guildId === guildId && entry.id.toLowerCase() === String(scrimId).toLowerCase());
  if (!item) return { error: 'not-found' };
  if (item.status !== 'scheduled') return { error: 'not-scheduled' };
  const host = getTeam(guildId, item.hostTeamId), opponent = getTeam(guildId, item.opponentTeamId);
  const reportingTeam = [host, opponent].find(team => team?.ownerId === reporterId);
  if (!reportingTeam || ![item.hostTeamId, item.opponentTeamId].includes(winnerTeamId)) return { error: 'not-authorised' };
  if (item.pendingResult) return { error: 'pending-confirmation' };
  item.pendingResult = { winnerTeamId, reportedBy: reporterId, reportedAt: new Date().toISOString() };
  await saveStore(); return { scrim: getScrim(guildId, scrimId) };
}

export async function confirmScrimResult(guildId, scrimId, confirmerId) {
  const item = state.scrims.find(entry => entry.guildId === guildId && entry.id.toLowerCase() === String(scrimId).toLowerCase());
  if (!item) return { error: 'not-found' };
  if (!item.pendingResult) return { error: 'no-pending-result' };
  const host = getTeam(guildId, item.hostTeamId), opponent = getTeam(guildId, item.opponentTeamId);
  const otherCaptain = [host?.ownerId, opponent?.ownerId].find(id => id && id !== item.pendingResult.reportedBy);
  if (confirmerId !== otherCaptain) return { error: 'not-opponent-captain' };
  item.winnerTeamId = item.pendingResult.winnerTeamId;
  item.confirmedBy = confirmerId; item.completedAt = new Date().toISOString();
  item.pendingResult = null; item.status = 'completed';
  await saveStore(); return { scrim: getScrim(guildId, scrimId) };
}

export async function createTournament(entry) {
  if (!entry?.guildId || !entry?.ownerId || typeof entry.name !== 'string' || entry.name.trim().length < 3 || entry.name.trim().length > 60 || typeof entry.game !== 'string' || entry.game.trim().length < 2 || entry.game.trim().length > 40 || !validateTournamentSize(entry.size)) throw new Error('Tournament details are invalid. Choose 4, 8 or 16 players.');
  const tournament = { id: 'CUP-' + crypto.randomUUID().slice(0, 6).toUpperCase(), guildId: entry.guildId, ownerId: entry.ownerId, name: entry.name.trim(), game: entry.game.trim(), size: entry.size, participants: [], matches: [], status: 'registration', createdAt: new Date().toISOString() };
  state.tournaments.push(tournament); await saveStore(); return { ...tournament, participants: [], matches: [] };
}
export async function joinTournament(guildId, tournamentId, userId) {
  const tournament = state.tournaments.find(item => item.guildId === guildId && item.id.toLowerCase() === String(tournamentId).toLowerCase());
  if (!tournament) return { error: 'not-found' };
  if (tournament.status !== 'registration') return { error: 'registration-closed' };
  if (tournament.participants.includes(userId)) return { error: 'already-joined' };
  if (tournament.participants.length >= tournament.size) return { error: 'full' };
  tournament.participants.push(userId);
  if (tournament.participants.length === tournament.size) {
    tournament.matches = buildTournamentBracket(tournament.id, tournament.participants);
    tournament.status = 'in_progress';
  }
  await saveStore(); return { tournament: getTournament(guildId, tournamentId) };
}
export async function leaveTournament(guildId, tournamentId, userId) {
  const tournament = state.tournaments.find(item => item.guildId === guildId && item.id.toLowerCase() === String(tournamentId).toLowerCase());
  if (!tournament) return { error: 'not-found' };
  if (tournament.status !== 'registration') return { error: 'registration-closed' };
  if (!tournament.participants.includes(userId)) return { error: 'not-joined' };
  tournament.participants = tournament.participants.filter(id => id !== userId); await saveStore(); return { tournament: getTournament(guildId, tournamentId) };
}
export async function reportTournamentResult(guildId, tournamentId, matchId, reporterId, winnerId) {
  const tournament = state.tournaments.find(item => item.guildId === guildId && item.id.toLowerCase() === String(tournamentId).toLowerCase());
  if (!tournament) return { error: 'not-found' };
  if (tournament.status !== 'in_progress') return { error: 'not-active' };
  const result = reportMatchResult(tournament.matches, matchId, reporterId, winnerId);
  if (result.error) return result;
  tournament.matches = result.matches;
  await saveStore();
  return { match: result.match };
}
export async function confirmTournamentResult(guildId, tournamentId, matchId, confirmerId) {
  const tournament = state.tournaments.find(item => item.guildId === guildId && item.id.toLowerCase() === String(tournamentId).toLowerCase());
  if (!tournament) return { error: 'not-found' };
  if (tournament.status !== 'in_progress') return { error: 'not-active' };
  const result = confirmMatchResult(tournament.matches, matchId, confirmerId);
  if (result.error) return result;
  tournament.matches = result.matches;
  if (result.completed) {
    tournament.status = 'completed';
    tournament.winnerId = result.winnerId;
    tournament.completedAt = new Date().toISOString();
  }
  await saveStore();
  return { tournament: getTournament(guildId, tournamentId), winnerId: result.winnerId };
}
export async function cancelTournament(guildId, tournamentId, actorId, canModerate = false) {
  const tournament = state.tournaments.find(item => item.guildId === guildId && item.id.toLowerCase() === String(tournamentId).toLowerCase());
  if (!tournament) return { error: 'not-found' };
  if (tournament.ownerId !== actorId && !canModerate) return { error: 'not-owner' };
  if (tournament.status === 'completed' || tournament.status === 'cancelled') return { error: 'already-finished' };
  tournament.status = 'cancelled'; tournament.cancelledAt = new Date().toISOString(); tournament.cancelledBy = actorId;
  await saveStore(); return { tournament: getTournament(guildId, tournamentId) };
}


export function getCommunityEvents(guildId, includeFinished = false) {
  return state.communityEvents.filter(event => event.guildId === guildId && (includeFinished || event.status === 'scheduled'))
    .sort((a, b) => a.startsAt - b.startsAt)
    .map(event => ({ ...event, attendees: [...event.attendees], waitlist: [...event.waitlist], attendance: { ...event.attendance } }));
}

export function getCommunityEvent(guildId, eventId) {
  const event = state.communityEvents.find(item => item.guildId === guildId && item.id.toLowerCase() === String(eventId).toLowerCase());
  return event ? { ...event, attendees: [...event.attendees], waitlist: [...event.waitlist], attendance: { ...event.attendance } } : null;
}

export async function createCommunityEvent(entry) {
  if (!entry?.guildId || !entry?.ownerId || !entry?.channelId || !validateEventDetails(entry.name, entry.description || '', entry.startsAt, entry.capacity, entry.reminderMinutes ?? 15)) {
    throw new Error('Event details are invalid. Check the name, future start time, capacity and reminder.');
  }
  const event = {
    id: 'EVT-' + crypto.randomUUID().slice(0, 6).toUpperCase(),
    guildId: entry.guildId,
    ownerId: entry.ownerId,
    channelId: entry.channelId,
    messageId: null,
    name: entry.name.trim(),
    description: (entry.description || '').trim().slice(0, 1000),
    startsAt: entry.startsAt,
    capacity: entry.capacity,
    reminderMinutes: entry.reminderMinutes ?? 15,
    reminderSentAt: null,
    attendees: [entry.ownerId],
    waitlist: [],
    attendance: {},
    status: 'scheduled',
    createdAt: new Date().toISOString(),
  };
  state.communityEvents.push(event);
  await saveStore();
  return getCommunityEvent(entry.guildId, event.id);
}

export async function setCommunityEventMessage(guildId, eventId, messageId) {
  const event = state.communityEvents.find(item => item.guildId === guildId && item.id.toLowerCase() === String(eventId).toLowerCase());
  if (!event) return null;
  event.messageId = messageId;
  await saveStore();
  return getCommunityEvent(guildId, eventId);
}

export async function joinCommunityEvent(guildId, eventId, userId) {
  const event = state.communityEvents.find(item => item.guildId === guildId && item.id.toLowerCase() === String(eventId).toLowerCase());
  if (!event) return { error: 'not-found' };
  const result = joinEventState(event, userId);
  if (result.error) return result;
  await saveStore();
  return { event: getCommunityEvent(guildId, eventId), waitlisted: result.waitlisted };
}

export async function leaveCommunityEvent(guildId, eventId, userId) {
  const event = state.communityEvents.find(item => item.guildId === guildId && item.id.toLowerCase() === String(eventId).toLowerCase());
  if (!event) return { error: 'not-found' };
  const result = leaveEventState(event, userId);
  if (result.error) return result;
  await saveStore();
  return { event: getCommunityEvent(guildId, eventId), promoted: result.promoted, leftWaitlist: result.leftWaitlist };
}

export async function cancelCommunityEvent(guildId, eventId, actorId, canModerate = false) {
  const event = state.communityEvents.find(item => item.guildId === guildId && item.id.toLowerCase() === String(eventId).toLowerCase());
  if (!event) return { error: 'not-found' };
  if (event.status !== 'scheduled') return { error: 'not-open' };
  if (event.ownerId !== actorId && !canModerate) return { error: 'not-owner' };
  event.status = 'cancelled';
  event.cancelledAt = new Date().toISOString();
  event.cancelledBy = actorId;
  await saveStore();
  return { event: getCommunityEvent(guildId, eventId) };
}

export async function recordCommunityEventAttendance(guildId, eventId, userId, attended) {
  const event = state.communityEvents.find(item => item.guildId === guildId && item.id.toLowerCase() === String(eventId).toLowerCase());
  if (!event) return { error: 'not-found' };
  const result = markEventAttendanceState(event, userId, attended);
  if (result.error) return result;
  await saveStore();
  return { event: getCommunityEvent(guildId, eventId) };
}

export function getDueCommunityEventReminders(now = Date.now()) {
  return state.communityEvents.filter(event => event.status === 'scheduled' && !event.reminderSentAt && event.reminderMinutes > 0 && event.startsAt - event.reminderMinutes * 60_000 <= now && event.startsAt > now)
    .map(event => ({ ...event, attendees: [...event.attendees] }));
}

export async function markCommunityEventReminderSent(guildId, eventId, sentAt = Date.now()) {
  const event = state.communityEvents.find(item => item.guildId === guildId && item.id.toLowerCase() === String(eventId).toLowerCase());
  if (!event || event.reminderSentAt || event.status !== 'scheduled') return false;
  event.reminderSentAt = sentAt;
  await saveStore();
  return true;
}

export async function completeCommunityEvents(now = Date.now()) {
  const completed = [];
  for (const event of state.communityEvents) {
    if (event.status === 'scheduled' && event.startsAt <= now) {
      event.status = 'completed';
      event.completedAt = new Date(now).toISOString();
      completed.push({ ...event, attendees: [...event.attendees], waitlist: [...event.waitlist], attendance: { ...event.attendance } });
    }
  }
  if (completed.length) await saveStore();
  return completed;
}

export function getInviteTrackingSettings(guildId) {
  const existing = state.inviteTracking[guildId] ?? {};
  return {
    enabled: existing.enabled === true,
    logChannelId: existing.logChannelId ?? null,
    members: { ...(existing.members ?? {}) },
    inviters: { ...(existing.inviters ?? {}) },
    unknownJoins: Number(existing.unknownJoins) || 0,
    updatedAt: existing.updatedAt ?? null,
  };
}

export async function updateInviteTrackingSettings(guildId, patch) {
  if (typeof guildId !== 'string' || !guildId || !patch || typeof patch !== 'object') {
    throw new Error('Invalid invite tracking settings.');
  }
  const current = getInviteTrackingSettings(guildId);
  const next = {
    ...current,
    ...patch,
    members: current.members,
    inviters: current.inviters,
    unknownJoins: current.unknownJoins,
    updatedAt: new Date().toISOString(),
  };
  if (patch.logChannelId !== undefined && patch.logChannelId !== null && !/^\d{17,20}$/.test(patch.logChannelId)) {
    throw new Error('Invalid invite log channel ID.');
  }
  if (patch.enabled !== undefined && typeof patch.enabled !== 'boolean') throw new Error('Invite tracking enabled must be a boolean.');
  state.inviteTracking[guildId] = next;
  await saveStore();
  return getInviteTrackingSettings(guildId);
}

export async function recordInviteJoin({ guildId, memberId, inviterId = null, code = null, ambiguous = false }) {
  if (!guildId || !memberId) throw new Error('Invite attribution needs a guild and member.');
  const current = getInviteTrackingSettings(guildId);
  if (current.members[memberId]) return { duplicate: true, attribution: current.members[memberId] };
  const attributedInviterId = !ambiguous && inviterId ? inviterId : null;
  const record = { memberId, inviterId: attributedInviterId, code: code ?? null, ambiguous: Boolean(ambiguous), joinedAt: new Date().toISOString() };
  current.members[memberId] = record;
  if (attributedInviterId) {
    const stats = current.inviters[attributedInviterId] ?? { joins: 0, codes: {} };
    stats.joins += 1;
    if (code) stats.codes[code] = (stats.codes[code] ?? 0) + 1;
    current.inviters[attributedInviterId] = stats;
  } else {
    current.unknownJoins += 1;
  }
  state.inviteTracking[guildId] = { ...current, updatedAt: new Date().toISOString() };
  await saveStore();
  return { duplicate: false, attribution: record };
}

export function getInviteLeaderboard(guildId, limit = 10) {
  const settings = getInviteTrackingSettings(guildId);
  const safeLimit = Math.max(1, Math.min(25, Number.isInteger(limit) ? limit : 10));
  return Object.entries(settings.inviters)
    .map(([inviterId, stats]) => ({ inviterId, joins: Number(stats.joins) || 0 }))
    .sort((a, b) => b.joins - a.joins || a.inviterId.localeCompare(b.inviterId))
    .slice(0, safeLimit);
}

export function getInviteUserStats(guildId, userId) {
  const settings = getInviteTrackingSettings(guildId);
  const stats = settings.inviters[userId];
  return { joins: Number(stats?.joins) || 0, codes: { ...(stats?.codes ?? {}) } };
}

export function getGuildSettings(guildId) {
  const defaults = {
    automod: { enabled: false, blockInvites: false, maxMentions: 5, maxMessages: 6, windowSeconds: 8, blockedWords: [] },
    leveling: { minXp: 15, maxXp: 25, cooldownSeconds: 60, rewards: [] },
    raidProtection: { enabled: true, threshold: 8, windowSeconds: 20, minimumAccountAgeHours: 24 },
    antiNuke: { enabled: true, threshold: 3, windowSeconds: 10, alertOnly: true, bypassRoleIds: [] },
    threatMonitor: { enabled: true, roleChanges: true, webhookChanges: true, botAdditions: true, alertOnly: true, bypassRoleIds: [] },
    massMentionProtection: { enabled: false, maxMentions: 8, blockEveryone: true, blockHere: true },
    selfRoles: [], logChannelId: null, welcomeChannelId: null, suggestionsChannelId: null,
    autoroleRoleId: null, birthdayChannelId: null, verificationChannelId: null,
    verificationRoleId: null, verifiedRoleId: null, unverifiedRoleId: null,
    rulesChannelId: null, verifyChannelId: null, memberRoleId: null, staffRoleId: null,
    tempVoiceJoinChannelId: null, tempVoiceCategoryId: null, tempVoicePrefix: '➕・',
    tempVoiceChannelIds: [], pendingPermissionPlan: null, permissionPlanCreatedAt: null,
    lastPermissionSnapshot: null, permissionAppliedAt: null,
    welcomeMessage: 'Welcome {user} to **{server}**!', aiEnabled: false, aiKnowledge: '', memberMilestonesChannelId: null, socialChannelId: null, starboardExcludedChannelIds: [], applicationReviewChannelId:null, communityStaffRoleId:null, applicationApprovedRoleId:null, confessionReviewChannelId:null, confessionChannelId:null,
  };
  const existing = state.settings[guildId] ?? {};
  state.settings[guildId] = {
    ...defaults,
    ...existing,
    automod: { ...defaults.automod, ...(existing.automod ?? {}) },
    leveling: { ...defaults.leveling, ...(existing.leveling ?? {}) },
    raidProtection: { ...defaults.raidProtection, ...(existing.raidProtection ?? {}) },
    antiNuke: { ...defaults.antiNuke, ...(existing.antiNuke ?? {}), alertOnly: true },
    threatMonitor: { ...defaults.threatMonitor, ...(existing.threatMonitor ?? {}), alertOnly: true },
    massMentionProtection: { ...defaults.massMentionProtection, ...(existing.massMentionProtection ?? {}) },
  };
  if (!Array.isArray(state.settings[guildId].antiNuke.bypassRoleIds)) state.settings[guildId].antiNuke.bypassRoleIds = [];
  if (!Array.isArray(state.settings[guildId].threatMonitor.bypassRoleIds)) state.settings[guildId].threatMonitor.bypassRoleIds = [];
  if (!Array.isArray(state.settings[guildId].leveling.rewards)) state.settings[guildId].leveling.rewards = [];
  if (!Array.isArray(state.settings[guildId].tempVoiceChannelIds)) state.settings[guildId].tempVoiceChannelIds = [];
  if (!Array.isArray(state.settings[guildId].selfRoles)) state.settings[guildId].selfRoles = [];
  if (!Array.isArray(state.settings[guildId].automod.blockedWords)) state.settings[guildId].automod.blockedWords = [];
  return state.settings[guildId];
}

export async function updateGuildSettings(guildId, patch) {
  const current = getGuildSettings(guildId);
  state.settings[guildId] = {
    ...current,
    ...patch,
    automod: { ...current.automod, ...(patch.automod ?? {}) },
    leveling: { ...current.leveling, ...(patch.leveling ?? {}) },
    raidProtection: { ...current.raidProtection, ...(patch.raidProtection ?? {}) },
    antiNuke: { ...current.antiNuke, ...(patch.antiNuke ?? {}), alertOnly: true, bypassRoleIds: Array.isArray(patch.antiNuke?.bypassRoleIds) ? [...new Set(patch.antiNuke.bypassRoleIds)] : current.antiNuke.bypassRoleIds },
    threatMonitor: { ...current.threatMonitor, ...(patch.threatMonitor ?? {}), alertOnly: true, bypassRoleIds: Array.isArray(patch.threatMonitor?.bypassRoleIds) ? [...new Set(patch.threatMonitor.bypassRoleIds)] : current.threatMonitor.bypassRoleIds },
    massMentionProtection: { ...current.massMentionProtection, ...(patch.massMentionProtection ?? {}) },
  };
  await saveStore();
  return state.settings[guildId];
}


export async function setGuildModuleSetting(guildId, moduleId, definition, value, actorId) {
  if (!db) throw new Error('VANTA database has not been initialized.');
  if (!guildId || !moduleId || !definition?.key || !Array.isArray(definition.path) || !definition.path.length || !actorId) {
    throw new Error('Invalid module setting update.');
  }
  const current = getGuildSettings(guildId);
  const previous = definition.path.reduce((result, key) => result?.[key], current) ?? null;
  const next = structuredClone(current);
  let target = next;
  for (const key of definition.path.slice(0, -1)) {
    if (!target[key] || typeof target[key] !== 'object' || Array.isArray(target[key])) target[key] = {};
    target = target[key];
  }
  target[definition.path.at(-1)] = value;
  state.settings[guildId] = next;
  state.auditEvents.push({
    id: crypto.randomUUID(),
    guildId,
    actorId,
    moduleId,
    key: definition.key,
    oldValue: previous,
    newValue: value,
    createdAt: new Date().toISOString(),
  });
  if (state.auditEvents.length > 1000) state.auditEvents.splice(0, state.auditEvents.length - 1000);
  await saveStore();
  return { previous, value };
}

export async function applyGuildConfigurationImport(guildId, changes, actorId) {
  if (!db) throw new Error('VANTA database has not been initialized.');
  if (!guildId || !actorId || !Array.isArray(changes) || !changes.length || changes.length > 100) {
    throw new Error('Invalid configuration import request.');
  }
  const current = structuredClone(getGuildSettings(guildId));
  const next = structuredClone(current);
  const seen = new Set();
  const auditEntries = [];
  for (const change of changes) {
    const identity = change?.moduleId + '.' + change?.key;
    if (seen.has(identity)) throw new Error('Duplicate setting in configuration import: ' + identity + '.');
    seen.add(identity);
    const definition = getSettingDefinition(change?.moduleId, change?.key);
    if (!definition || !['boolean', 'integer'].includes(definition.type)) {
      throw new Error('Unsupported setting in configuration import: ' + identity + '.');
    }
    const parsed = parseSettingValue(definition, String(change.value));
    if (!parsed.valid || (definition.type === 'boolean' && typeof change.value !== 'boolean') || (definition.type === 'integer' && !Number.isInteger(change.value))) {
      throw new Error('Invalid value for ' + identity + '.');
    }
    const previous = definition.path.reduce((value, key) => value?.[key], next);
    let target = next;
    for (const key of definition.path.slice(0, -1)) {
      if (!target[key] || typeof target[key] !== 'object' || Array.isArray(target[key])) target[key] = {};
      target = target[key];
    }
    target[definition.path.at(-1)] = parsed.value;
    if (previous !== parsed.value) {
      auditEntries.push({
        id: crypto.randomUUID(), guildId, actorId, moduleId: change.moduleId,
        key: change.key, oldValue: previous ?? null, newValue: parsed.value,
        createdAt: new Date().toISOString(), source: 'configuration-import',
      });
    }
  }
  if (next.leveling.minXp > next.leveling.maxXp) {
    throw new Error('Minimum XP cannot be higher than maximum XP.');
  }
  if (!auditEntries.length) return { changed: 0, unchanged: changes.length };
  const previousAuditEvents = state.auditEvents;
  state.settings[guildId] = next;
  state.auditEvents = [...previousAuditEvents, ...auditEntries].slice(-1000);
  try {
    await saveStore();
  } catch (error) {
    state.settings[guildId] = current;
    state.auditEvents = previousAuditEvents;
    throw error;
  }
  return { changed: auditEntries.length, unchanged: changes.length - auditEntries.length };
}

export function getModuleSettingHistory(guildId, limit = 10) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('History limit must be between 1 and 100.');
  return state.auditEvents.filter(entry => entry.guildId === guildId).slice(-limit).reverse();
}

function recordEconomyTransaction({ guildId, userId, type, amount, balance, counterpartyId = null, transactionId = crypto.randomUUID(), description = '' }) {
  const entry = createLedgerEntry({ guildId, userId, type, amount, balance, counterpartyId, transactionId, description });
  state.economyLedger.push(entry);
  if (state.economyLedger.length > 10000) state.economyLedger.splice(0, state.economyLedger.length - 10000);
  return entry;
}

export function getEconomyHistory(guildId, userId, limit = 10, offset = 0) {
  return getLedgerHistory(state.economyLedger, guildId, userId, limit, offset);
}

export function getQuestBoard(guildId, userId, now = Date.now()) {
  const board = {};
  for (const period of ['daily', 'weekly']) {
    const periodKey = getQuestPeriodKey(period, now);
    board[period] = QUESTS[period].map(quest => {
      const key = questProgressKey(guildId, userId, period, periodKey, quest.id);
      const saved = state.questProgress[key] ?? { progress: 0, claimed: false };
      const progress = Math.min(quest.target, Math.max(0, Number.isSafeInteger(saved.progress) ? saved.progress : 0));
      return { ...quest, period, periodKey, progress, claimed: saved.claimed === true, completed: progress >= quest.target };
    });
  }
  return board;
}

export async function recordQuestProgress(guildId, userId, action, amount = 1) {
  if (!guildId || !userId || !['message', 'daily_claim', 'work_claim'].includes(action) || !Number.isSafeInteger(amount) || amount < 1) {
    throw new Error('Invalid quest progress event.');
  }
  let changed = false;
  for (const period of ['daily', 'weekly']) {
    const periodKey = getQuestPeriodKey(period);
    for (const quest of QUESTS[period].filter(item => item.action === action)) {
      const key = questProgressKey(guildId, userId, period, periodKey, quest.id);
      const next = advanceQuestProgress(state.questProgress[key], quest, amount);
      const previous = state.questProgress[key] ?? { progress: 0, claimed: false };
      if (next.progress !== previous.progress) {
        state.questProgress[key] = { progress: next.progress, claimed: previous.claimed === true };
        changed = true;
      }
    }
  }
  if (changed) await saveStore();
  return getQuestBoard(guildId, userId);
}

export async function claimCompletedQuests(guildId, userId, now = Date.now()) {
  if (!guildId || !userId) throw new Error('A guild and member are required to claim quests.');
  const board = getQuestBoard(guildId, userId, now);
  const completed = [...board.daily, ...board.weekly].filter(quest => quest.completed && !quest.claimed);
  if (!completed.length) return { claimedCount: 0, totalReward: 0, balance: account(guildId, userId).coins };
  const totalReward = completed.reduce((sum, quest) => sum + quest.reward, 0);
  const wallet = account(guildId, userId);
  const nextBalance = wallet.coins + totalReward;
  if (!Number.isSafeInteger(totalReward) || !Number.isSafeInteger(nextBalance)) throw new Error('Wallet balance limit reached.');
  for (const quest of completed) {
    wallet.coins += quest.reward;
    const key = questProgressKey(guildId, userId, quest.period, quest.periodKey, quest.id);
    state.questProgress[key] = { progress: quest.target, claimed: true };
    recordEconomyTransaction({
      guildId,
      userId,
      type: quest.period === 'daily' ? 'quest_daily' : 'quest_weekly',
      amount: quest.reward,
      balance: wallet.coins,
      transactionId: crypto.randomUUID(),
      description: 'Quest: ' + quest.title,
    });
  }
  const statsKey = guildId + ':' + userId;
  const stats = state.achievementStats[statsKey] ?? { messages: 0, lfgCreated: 0, lfgJoined: 0, questsClaimed: 0, reputationReceived: 0 };
  stats.questsClaimed = Math.min(Number.MAX_SAFE_INTEGER, stats.questsClaimed + completed.length);
  state.achievementStats[statsKey] = stats;
  await saveStore();
  return { claimedCount: completed.length, totalReward, balance: wallet.coins };
}

function account(guildId, userId) {
  const key = guildId + ':' + userId;
  state.economy[key] ??= { coins: 100, inventory: {}, lastDaily: 0, lastWork: 0, pet: null };
  return state.economy[key];
}

export function getAccount(guildId, userId) {
  return account(guildId, userId);
}

export async function changeCoins(guildId, userId, amount) {
  const current = account(guildId, userId);
  const nextBalance = current.coins + amount;
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(nextBalance) || nextBalance < 0) throw new Error('Insufficient funds or invalid amount.');
  current.coins = nextBalance;
  if (amount !== 0) recordEconomyTransaction({ guildId, userId, type: amount > 0 ? 'credit' : 'debit', amount: Math.abs(amount), balance: current.coins, description: 'Balance adjustment' });
  await saveStore();
  return current.coins;
}

export async function claimTimedReward(guildId, userId, field, cooldownMs, amount) {
  if (!['lastDaily', 'lastWork'].includes(field) || !Number.isSafeInteger(cooldownMs) || cooldownMs < 1 || !Number.isSafeInteger(amount) || amount < 1) {
    throw new Error('Invalid reward configuration.');
  }
  const current = account(guildId, userId);
  const now = Date.now();
  const remaining = cooldownMs - (now - (current[field] || 0));
  if (remaining > 0) return { claimed: false, remaining };
  const nextBalance = current.coins + amount;
  if (!Number.isSafeInteger(nextBalance)) throw new Error('Wallet balance limit reached.');
  current[field] = now;
  current.coins = nextBalance;
  recordEconomyTransaction({ guildId, userId, type: field === 'lastDaily' ? 'daily' : 'work', amount, balance: current.coins, description: field === 'lastDaily' ? 'Daily reward' : 'Work reward' });
  await saveStore();
  return { claimed: true, amount, balance: current.coins };
}

export async function purchaseItem(guildId, userId, itemId, price) {
  if (typeof itemId !== 'string' || !itemId || !Number.isSafeInteger(price) || price < 1) throw new Error('Invalid shop item.');
  const current = account(guildId, userId);
  if (current.coins < price) throw new Error('Insufficient funds.');
  current.coins -= price;
  current.inventory[itemId] = (current.inventory[itemId] ?? 0) + 1;
  recordEconomyTransaction({ guildId, userId, type: 'purchase', amount: price, balance: current.coins, description: 'Purchased ' + itemId });
  await saveStore();
  return { balance: current.coins, count: current.inventory[itemId] };
}

export async function transferCoins(guildId, fromUserId, toUserId, amount) {
  if (fromUserId === toUserId || !Number.isSafeInteger(amount) || amount < 1) throw new Error('Invalid transfer.');
  const sender = account(guildId, fromUserId);
  const recipient = account(guildId, toUserId);
  if (sender.coins < amount) throw new Error('Insufficient funds.');
  const recipientBalance = recipient.coins + amount;
  if (!Number.isSafeInteger(recipientBalance)) throw new Error('Recipient wallet balance limit reached.');
  sender.coins -= amount;
  recipient.coins = recipientBalance;
  const transactionId = crypto.randomUUID();
  recordEconomyTransaction({ guildId, userId: fromUserId, type: 'transfer_out', amount, balance: sender.coins, counterpartyId: toUserId, transactionId, description: 'V-Coins sent' });
  recordEconomyTransaction({ guildId, userId: toUserId, type: 'transfer_in', amount, balance: recipient.coins, counterpartyId: fromUserId, transactionId, description: 'V-Coins received' });
  await saveStore();
}

export async function addItem(guildId, userId, itemId, amount = 1) {
  const current = account(guildId, userId);
  current.inventory[itemId] = (current.inventory[itemId] ?? 0) + amount;
  await saveStore();
}

export async function setPet(guildId, userId, pet) {
  account(guildId, userId).pet = pet;
  await saveStore();
}

export function getReputation(guildId, userId) {
  return countReputation(state.reputationEntries, guildId, userId);
}

export function getReputationPrivacy(guildId, userId) {
  return state.reputationPrivacy[guildId + ':' + userId] === 'private' ? 'private' : 'public';
}

export async function setReputationPrivacy(guildId, userId, visibility) {
  if (!guildId || !userId || !['public', 'private'].includes(visibility)) throw new Error('Choose public or private reputation visibility.');
  const key = guildId + ':' + userId;
  if (visibility === 'private') state.reputationPrivacy[key] = 'private';
  else delete state.reputationPrivacy[key];
  await saveStore();
  return visibility;
}

export async function giveReputation({ guildId, giverId, targetId, reason, now = Date.now() }) {
  const entry = validateReputationGive({ guildId, giverId, targetId, reason, now });
  if (getReputationPrivacy(guildId, targetId) === 'private') return { ok: false, reason: 'private' };
  const cooldown = getReputationCooldown(state.reputationEntries.filter(item => item.guildId === guildId), giverId, targetId, now);
  if (!cooldown.allowed) return { ok: false, reason: 'cooldown', remaining: cooldown.remaining };
  entry.id = 'REP-' + crypto.randomUUID().slice(0, 8).toUpperCase();
  state.reputationEntries.push(entry);
  const statsKey = guildId + ':' + targetId;
  const stats = state.achievementStats[statsKey] ?? { messages: 0, lfgCreated: 0, lfgJoined: 0, questsClaimed: 0, reputationReceived: 0 };
  stats.reputationReceived = Math.min(Number.MAX_SAFE_INTEGER, stats.reputationReceived + 1);
  state.achievementStats[statsKey] = stats;
  await saveStore();
  return { ok: true, reputation: getReputation(guildId, targetId), entry: { ...entry } };
}


export function getReputationEntries(guildId, targetId, limit = 10) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 25) throw new Error('Limit must be between 1 and 25.');
  return state.reputationEntries.filter(entry => entry.guildId === guildId && (!targetId || entry.targetId === targetId))
    .slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, limit).map(entry => ({ ...entry }));
}

export async function removeReputationEntry(guildId, entryId, moderatorId, moderationReason) {
  if (!guildId || !entryId || !moderatorId || typeof moderationReason !== 'string' || moderationReason.trim().length < 3 || moderationReason.trim().length > 300) {
    throw new Error('A moderation removal needs an entry, moderator and a 3–300 character reason.');
  }
  const index = state.reputationEntries.findIndex(entry => entry.guildId === guildId && entry.id?.toLowerCase() === entryId.toLowerCase());
  if (index < 0) return { ok: false, reason: 'not-found' };
  const [entry] = state.reputationEntries.splice(index, 1);
  state.reputationModerationLog ??= [];
  state.reputationModerationLog.push({ guildId, entryId: entry.id, targetId: entry.targetId, giverId: entry.giverId, moderatorId, reason: moderationReason.trim(), removedAt: new Date().toISOString() });
  await saveStore();
  return { ok: true, entry: { ...entry } };
}

export function getReputationLeaderboard(guildId, limit = 10) {
  return buildReputationLeaderboard(state.reputationEntries, state.reputationPrivacy, guildId, limit);
}

export function getMemberProfile(guildId, userId) {
  const key = guildId + ':' + userId;
  const existing = state.profiles[key] ?? {};
  return {
    guildId,
    userId,
    bio: '',
    favoriteGame: '',
    platform: '',
    title: '',
    gameUsername: '',
    gameRank: '',
    visibility: 'public',
    createdAt: null,
    updatedAt: null,
    ...existing,
  };
}

export async function updateMemberProfile(guildId, userId, patch) {
  if (!guildId || !userId || !patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new Error('A profile update needs a guild, member and valid profile fields.');
  }
  const allowed = ['bio', 'favoriteGame', 'platform', 'title', 'gameUsername', 'gameRank', 'visibility'];
  const current = getMemberProfile(guildId, userId);
  const next = { ...current };
  for (const field of allowed) {
    if (!Object.hasOwn(patch, field)) continue;
    if (field === 'visibility') {
      if (!['public', 'private'].includes(patch[field])) throw new Error('Profile visibility must be public or private.');
      next[field] = patch[field];
      continue;
    }
    if (typeof patch[field] !== 'string') throw new Error('Profile fields must be text.');
    const limits = { bio: 250, favoriteGame: 40, platform: 40, title: 32, gameUsername: 48, gameRank: 40 };
    const value = patch[field].trim();
    if (value.length > limits[field]) throw new Error(field + ' is too long (maximum ' + limits[field] + ' characters).');
    next[field] = value;
  }
  next.createdAt = current.createdAt || new Date().toISOString();
  next.updatedAt = new Date().toISOString();
  state.profiles[guildId + ':' + userId] = next;
  await saveStore();
  return { ...next };
}

export function getAchievementStats(guildId, userId) {
  const saved = state.achievementStats[guildId + ':' + userId] ?? {};
  return { messages: 0, lfgCreated: 0, lfgJoined: 0, questsClaimed: 0, reputationReceived: 0, ...saved };
}

export function getSeason(guildId) {
  return state.seasons[guildId] ?? null;
}
export async function configureSeason(guildId, input) {
  if (!guildId) throw new Error('A server is required.');
  const season = validateSeason(input);
  const saved = { ...season, id: String(season.startsAt) };
  state.seasons[guildId] = saved;
  await saveStore();
  return { ...saved };
}
export function getBestSeasonXp(guildId, userId) {
  const prefix = guildId + ':';
  const suffix = ':' + userId;
  return Object.entries(state.seasonalXp).filter(([key]) => key.startsWith(prefix) && key.endsWith(suffix))
    .reduce((best, [, value]) => Math.max(best, Number.isSafeInteger(value?.xp) ? value.xp : 0), 0);
}
export function getSeasonXp(guildId, userId) {
  const season = getSeason(guildId);
  if (!season) return 0;
  return state.seasonalXp[guildId + ':' + season.id + ':' + userId]?.xp ?? 0;
}
export function getSeasonLeaderboard(guildId, limit = 10) {
  const season = getSeason(guildId);
  return season ? buildSeasonLeaderboard(state.seasonalXp, guildId, season.id, limit) : [];
}
export async function claimSeasonRewards(guildId, userId) {
  const season = getSeason(guildId);
  if (!season) return { claimed: [], coins: 0 };
  const xp = getSeasonXp(guildId, userId), claimed = [];
  const wallet = account(guildId, userId);
  for (const tier of SEASON_REWARD_TIERS) {
    const key = guildId + ':' + season.id + ':' + userId + ':' + tier.id;
    if (xp < tier.xp || state.seasonalClaims[key]) continue;
    if (!Number.isSafeInteger(wallet.coins + tier.coins)) throw new Error('Wallet balance limit reached.');
    wallet.coins += tier.coins;
    state.seasonalClaims[key] = true;
    recordEconomyTransaction({ guildId, userId, type: 'season_reward', amount: tier.coins, balance: wallet.coins, description: season.name + ': ' + tier.title });
    claimed.push(tier);
  }
  if (claimed.length) await saveStore();
  return { claimed, coins: claimed.reduce((sum, tier) => sum + tier.coins, 0) };
}

export function getXp(guildId, userId) {
  return state.xp[guildId + ':' + userId] ?? { xp: 0, level: 0 };
}

export async function addXp(guildId, userId, amount) {
  const key = guildId + ':' + userId;
  const current = getXp(guildId, userId);
  current.xp += amount;
  const statsKey = guildId + ':' + userId;
  const stats = state.achievementStats[statsKey] ?? { messages: 0, lfgCreated: 0, lfgJoined: 0, questsClaimed: 0, reputationReceived: 0 };
  stats.messages = Math.min(Number.MAX_SAFE_INTEGER, stats.messages + 1);
  state.achievementStats[statsKey] = stats;
  const level = Math.floor(Math.sqrt(current.xp / 100));
  const gained = level > current.level;
  current.level = level;
  state.xp[key] = current;
  const season = getSeason(guildId);
  if (isSeasonActive(season)) {
    const seasonKey = guildId + ':' + season.id + ':' + userId;
    const seasonal = state.seasonalXp[seasonKey] ?? { xp: 0 };
    seasonal.xp += amount;
    state.seasonalXp[seasonKey] = seasonal;
  }
  await saveStore();
  return { ...current, gained };
}

export async function addReminder(entry) {
  state.reminders.push(entry);
  await saveStore();
}

export function getDueReminders(now = Date.now()) {
  return state.reminders.filter((reminder) => reminder.dueAt <= now);
}

export async function removeReminder(id) {
  state.reminders = state.reminders.filter((reminder) => reminder.id !== id);
  await saveStore();
}

export async function createGiveaway(entry) {
  state.giveaways.push(entry);
  await saveStore();
}

export function getGiveaways(guildId) {
  return state.giveaways.filter((giveaway) => giveaway.guildId === guildId && !giveaway.ended);
}

export async function endGiveaway(id, winnerId) {
  const giveaway = state.giveaways.find((entry) => entry.id === id);
  if (!giveaway || giveaway.ended) return null;
  giveaway.ended = true;
  giveaway.winnerId = winnerId;
  await saveStore();
  return giveaway;
}

export async function setBirthday(guildId, userId, date) {
  state.birthdays[guildId + ':' + userId] = date;
  await saveStore();
}

export function getBirthdaysToday(monthDay) {
  return Object.entries(state.birthdays)
    .filter(([, date]) => date === monthDay)
    .map(([key]) => {
      const [guildId, userId] = key.split(':');
      return { guildId, userId };
    });
}

export function hasBirthdayAnnounced(guildId, userId, dateKey) {
  return state.birthdayAnnouncements[guildId + ':' + userId] === dateKey;
}

export async function markBirthdayAnnounced(guildId, userId, dateKey) {
  state.birthdayAnnouncements[guildId + ':' + userId] = dateKey;
  await saveStore();
}

export async function createAutomationWorkflow(entry) {
  const validation = validateAutomationWorkflow(entry);
  if (!validation.ok) {
    const messages = {
      invalid: 'Invalid workflow details.',
      owner: 'A workflow must belong to a server and have an owner.',
      trigger: 'Choose a supported trigger.',
      action: 'That action is not allowed.',
      channel: 'Choose a valid text channel.',
      message: 'The message must contain 1–1800 characters.',
      mentions: 'Mass mentions are not allowed in automation messages.',
      keyword: 'A keyword trigger needs a 2–80 character keyword.',
      'run-at': 'A scheduled workflow must be within the next year.',
      role: 'Choose a valid role for the workflow.',
      'role-trigger': 'Role assignment is only supported for member-join triggers.',
    };
    throw new Error(messages[validation.reason] || 'Invalid workflow.');
  }
  const count = state.automationWorkflows.filter(workflow => workflow.guildId === entry.guildId).length;
  if (count >= MAX_AUTOMATIONS_PER_GUILD) throw new Error('This server has reached the 25-workflow limit.');
  const workflow = {
    id: 'AUTO-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
    guildId: entry.guildId,
    ownerId: entry.ownerId,
    triggerType: entry.triggerType,
    keyword: entry.triggerType === 'keyword' ? entry.keyword.trim() : '',
    actionType: entry.actionType || 'send_message',
    channelId: entry.actionType === 'assign_role' ? null : entry.channelId,
    message: entry.actionType === 'assign_role' ? '' : entry.message.trim(),
    roleId: entry.actionType === 'assign_role' ? entry.roleId : null,
    runAt: entry.triggerType === 'scheduled' ? entry.runAt : null,
    enabled: false,
    lastRunAt: 0,
    completedAt: null,
    createdAt: Date.now(),
  };
  state.automationWorkflows.push(workflow);
  await saveStore();
  return { ...workflow };
}

export function getAutomationWorkflows(guildId) {
  return state.automationWorkflows.filter(workflow => workflow.guildId === guildId)
    .slice().sort((a, b) => b.createdAt - a.createdAt).map(workflow => ({ ...workflow }));
}

export function getAutomationWorkflow(guildId, workflowId) {
  const workflow = state.automationWorkflows.find(item => item.guildId === guildId && item.id.toLowerCase() === String(workflowId).toLowerCase());
  return workflow ? { ...workflow } : null;
}

export function getEnabledAutomationWorkflows(guildId, triggerType, now = Date.now()) {
  return state.automationWorkflows.filter(workflow => workflow.guildId === guildId
    && workflow.enabled && workflow.triggerType === triggerType
    && !workflow.completedAt && now - (workflow.lastRunAt || 0) >= AUTOMATION_COOLDOWN_MS)
    .map(workflow => ({ ...workflow }));
}

export function getDueAutomationWorkflows(now = Date.now()) {
  return state.automationWorkflows.filter(workflow => workflow.enabled && workflow.triggerType === 'scheduled'
    && !workflow.completedAt && workflow.runAt <= now && now - (workflow.lastRunAt || 0) >= AUTOMATION_COOLDOWN_MS)
    .map(workflow => ({ ...workflow }));
}

export async function setAutomationWorkflowEnabled(guildId, workflowId, enabled) {
  const workflow = state.automationWorkflows.find(item => item.guildId === guildId && item.id.toLowerCase() === String(workflowId).toLowerCase());
  if (!workflow) throw new Error('Workflow not found in this server.');
  if (typeof enabled !== 'boolean') throw new Error('Workflow state must be enabled or disabled.');
  if (enabled && workflow.completedAt) throw new Error('A completed scheduled workflow cannot be re-enabled. Create a new one.');
  workflow.enabled = enabled;
  await saveStore();
  return { ...workflow };
}

export async function beginAutomationRun(guildId, workflowId, sourceKey, trigger) {
  const workflow = state.automationWorkflows.find(item => item.guildId === guildId && item.id === workflowId);
  if (!workflow || !workflow.enabled || workflow.completedAt) return null;
  const now = Date.now();
  if (now - (workflow.lastRunAt || 0) < AUTOMATION_COOLDOWN_MS) return null;
  const recentGuildRuns = state.automationRuns.filter(run => run.guildId === guildId && now - run.createdAt < 60 * 60 * 1000).length;
  if (recentGuildRuns >= MAX_AUTOMATION_RUNS_PER_GUILD_HOUR) return null;
  if (state.automationRuns.some(run => run.workflowId === workflowId && run.sourceKey === sourceKey)) return null;
  workflow.lastRunAt = now;
  const run = {
    id: 'RUN-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
    guildId,
    workflowId,
    sourceKey,
    trigger,
    status: 'pending',
    error: '',
    createdAt: now,
    completedAt: null,
  };
  state.automationRuns.push(run);
  if (state.automationRuns.length > 1000) state.automationRuns.splice(0, state.automationRuns.length - 1000);
  await saveStore();
  return { ...run };
}

export async function finishAutomationRun(guildId, workflowId, runId, status, error = '') {
  const run = state.automationRuns.find(item => item.guildId === guildId && item.workflowId === workflowId && item.id === runId);
  if (!run || !['success', 'failed'].includes(status)) return false;
  run.status = status;
  run.error = String(error).slice(0, 300);
  run.completedAt = Date.now();
  if (status === 'success') {
    const workflow = state.automationWorkflows.find(item => item.guildId === guildId && item.id === workflowId);
    if (workflow?.triggerType === 'scheduled') {
      workflow.completedAt = Date.now();
      workflow.enabled = false;
    }
  }
  await saveStore();
  return true;
}

export function getAutomationRuns(guildId, workflowId, limit = 10) {
  return state.automationRuns.filter(run => run.guildId === guildId && run.workflowId === workflowId)
    .slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, Math.min(25, Math.max(1, limit))).map(run => ({ ...run }));
}

async function saveStore() {
  writeQueue = writeQueue.catch(() => {}).then(() => {
    if (!db) throw new Error('VANTA database has not been initialized. Call loadStore() before using the store.');
    const now = new Date().toISOString();
    const persist = db.transaction(() => {
      db.prepare(`
        INSERT INTO app_state (id, state_json, updated_at)
        VALUES (1, ?, ?)
        ON CONFLICT(id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at
      `).run(JSON.stringify(state), now);

      const saveGuild = db.prepare(`
        INSERT INTO guild_settings (guild_id, settings_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(guild_id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at
      `);
      for (const [guildId, settings] of Object.entries(state.settings)) {
        saveGuild.run(guildId, JSON.stringify(settings), now);
      }
    });
    persist();
  });
  return writeQueue;
}

export function getGuildModuleStates(guildId) {
  if (!db) throw new Error('VANTA database has not been initialized.');
  const rows = db.prepare('SELECT module_id, enabled FROM guild_modules WHERE guild_id = ?').all(guildId);
  return Object.fromEntries(rows.map(row => [row.module_id, Boolean(row.enabled)]));
}

export function isGuildModuleEnabled(guildId, moduleId, defaultEnabled = true) {
  if (!db) throw new Error('VANTA database has not been initialized.');
  const row = db.prepare('SELECT enabled FROM guild_modules WHERE guild_id = ? AND module_id = ?').get(guildId, moduleId);
  return row ? Boolean(row.enabled) : defaultEnabled;
}

export async function setGuildModuleEnabled(guildId, moduleId, enabled) {
  if (!db) throw new Error('VANTA database has not been initialized.');
  if (typeof guildId !== 'string' || !guildId || typeof moduleId !== 'string' || !moduleId || typeof enabled !== 'boolean') {
    throw new Error('Invalid guild module configuration.');
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO guild_modules (guild_id, module_id, enabled, config_json, updated_at)
    VALUES (?, ?, ?, '{}', ?)
    ON CONFLICT(guild_id, module_id) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at
  `).run(guildId, moduleId, enabled ? 1 : 0, now);
  return enabled;
}


export async function consumeAIQuota(guildId, userId, now = Date.now()) {
  if (!guildId || !userId || !Number.isFinite(now)) return { ok: false, reason: 'invalid' };
  const day = getUtcDay(now);
  const cutoff = getUtcDay(now - 7 * 86400000);
  for (const key of Object.keys(state.aiUsage)) {
    const keyDay = key.slice(key.lastIndexOf(':') + 1);
    if (keyDay < cutoff) delete state.aiUsage[key];
  }
  const key = guildId + ':' + day;
  state.aiUsage[key] ??= { total: 0, users: {} };
  const usage = state.aiUsage[key];
  usage.users ??= {};
  if (usage.total >= 20) return { ok: false, reason: 'guild-limit', remaining: 0 };
  if ((usage.users[userId] || 0) >= 5) return { ok: false, reason: 'user-limit', remaining: 0 };
  usage.total += 1;
  usage.users[userId] = (usage.users[userId] || 0) + 1;
  await saveStore();
  return { ok: true, remaining: Math.min(20 - usage.total, 5 - usage.users[userId]) };
}

export function recordGuildActivity(guildId, kind, timestamp = Date.now()) {
  if (!db) throw new Error('VANTA database has not been initialized.');
  if (typeof guildId !== 'string' || !guildId || !['message', 'join'].includes(kind)) return false;
  const day = getUtcDay(timestamp);
  const column = kind === 'message' ? 'messages' : 'joins';
  db.prepare(`
    INSERT INTO guild_activity_daily (guild_id, day_utc, messages, joins)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(guild_id, day_utc) DO UPDATE SET ${column} = ${column} + 1
  `).run(guildId, day, kind === 'message' ? 1 : 0, kind === 'join' ? 1 : 0);
  return true;
}

export function getGuildActivitySummary(guildId, days = 7, now = Date.now()) {
  if (!db) throw new Error('VANTA database has not been initialized.');
  const safeDays = Math.max(1, Math.min(90, Number.isInteger(days) ? days : 7));
  const cutoff = getUtcDay(now - (safeDays - 1) * 86400000);
  return db.prepare(`
    SELECT day_utc AS dayUtc, SUM(messages) AS messages, SUM(joins) AS joins
    FROM guild_activity_daily
    WHERE guild_id = ? AND day_utc >= ?
    GROUP BY day_utc
    ORDER BY day_utc ASC
  `).all(guildId, cutoff).map(row => ({
    dayUtc: row.dayUtc,
    messages: Number(row.messages) || 0,
    joins: Number(row.joins) || 0,
  }));
}

export function getGuildAnalyticsRetention(guildId) {
  if (!db) throw new Error('VANTA database has not been initialized.');
  const row = db.prepare('SELECT retention_days FROM guild_analytics_settings WHERE guild_id = ?').get(guildId);
  return row?.retention_days ?? DEFAULT_ANALYTICS_RETENTION_DAYS;
}

export async function setGuildAnalyticsRetention(guildId, days) {
  if (!db) throw new Error('VANTA database has not been initialized.');
  if (typeof guildId !== 'string' || !guildId || !validateAnalyticsRetention(days)) {
    throw new Error('Analytics retention must be a whole number between 7 and 90 days.');
  }
  db.prepare(`
    INSERT INTO guild_analytics_settings (guild_id, retention_days, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(guild_id) DO UPDATE SET retention_days = excluded.retention_days, updated_at = excluded.updated_at
  `).run(guildId, days, new Date().toISOString());
  return days;
}

export async function purgeGuildAnalytics(guildId, now = Date.now()) {
  if (!db) throw new Error('VANTA database has not been initialized.');
  const retention = getGuildAnalyticsRetention(guildId);
  const cutoff = getUtcDay(now - retention * 86400000);
  const result = db.prepare('DELETE FROM guild_activity_daily WHERE guild_id = ? AND day_utc < ?').run(guildId, cutoff);
  return result.changes;
}

export async function purgeExpiredGuildAnalytics() {
  if (!db) throw new Error('VANTA database has not been initialized.');
  const result = db.prepare(`
    DELETE FROM guild_activity_daily
    WHERE day_utc < date('now', '-' || COALESCE((
      SELECT retention_days FROM guild_analytics_settings
      WHERE guild_analytics_settings.guild_id = guild_activity_daily.guild_id
    ), ?) || ' days')
  `).run(DEFAULT_ANALYTICS_RETENTION_DAYS);
  return result.changes;
}
