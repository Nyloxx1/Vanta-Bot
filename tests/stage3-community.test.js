import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('community applications and anonymous confessions persist with guild isolation and review states', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-stage3-'));
  const script = `
    import { loadStore, createApplication, getApplications, decideApplication, createConfession, reviewConfession, completeConfessionReview, updateGuildSettings, getGuildSettings } from './src/lib/store.js';
    await loadStore();
    await updateGuildSettings('guild-a', { applicationReviewChannelId:'channel-review-a', communityStaffRoleId:'role-staff-a', confessionReviewChannelId:'conf-review-a', confessionChannelId:'conf-public-a' });
    const settingsA = getGuildSettings('guild-a');
    const settingsB = getGuildSettings('guild-b');
    const app = await createApplication({guildId:'guild-a',userId:'member-1',reason:'I would like to join this community.',extra:'I play games.'});
    const initialApplicationRevision = app.application.revision;
    const duplicate = await createApplication({guildId:'guild-a',userId:'member-1',reason:'Another application from the same member.'});
    const isolated = await createApplication({guildId:'guild-b',userId:'member-1',reason:'I would like to join another community.'});
    const moreInfo = await decideApplication('guild-a',app.application.id,'staff-1','more-info','Please add details.');
    const moreInfoSnapshot = structuredClone(moreInfo.application);
    const resubmitted = await createApplication({guildId:'guild-a',userId:'member-1',reason:'Here are the additional details you requested.'});
    const resubmittedSnapshot = structuredClone(resubmitted.application);
    const stillPending = getApplications('guild-a','pending');
    const stalePanel = await decideApplication('guild-a',app.application.id,'staff-old','denied','',1);
    const approved = await decideApplication('guild-a',app.application.id,'staff-2','approved','Welcome!');
    const duplicateDecision = await decideApplication('guild-a',app.application.id,'staff-3','denied','');
    const confession = await createConfession({guildId:'guild-a',userId:'member-2',content:'I have something positive to share.'});
    const confessionOtherGuild = await reviewConfession('guild-b',confession.confession.id,'staff-1','publishing');
    const publishing = await reviewConfession('guild-a',confession.confession.id,'staff-1','publishing');
    const publishingSnapshot = structuredClone(publishing.confession);
    const published = await completeConfessionReview('guild-a',confession.confession.id,'published');
    const duplicateReview = await reviewConfession('guild-a',confession.confession.id,'staff-2','rejected');
    process.stdout.write(JSON.stringify({settingsA,settingsB,app,initialApplicationRevision,duplicate,isolated,moreInfoSnapshot,resubmittedSnapshot,resubmitted,stillPending,stalePanel,approved,duplicateDecision,confession,confessionOtherGuild,publishingSnapshot,publishing,published,duplicateReview}));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.settingsA.applicationReviewChannelId, 'channel-review-a');
    assert.equal(out.settingsB.applicationReviewChannelId, null);
    assert.match(out.app.application.id, /^APP-[A-F0-9]{8}$/);
    assert.equal(out.initialApplicationRevision, 1);
    assert.equal(out.duplicate.error, 'already-pending');
    assert.equal(out.isolated.application.status, 'pending');
    assert.equal(out.moreInfoSnapshot.status, 'pending');
    assert.equal(out.moreInfoSnapshot.decision, 'more-info');
    assert.equal(out.resubmitted.updated, true);
    assert.equal(out.resubmitted.application.revision, 2);
    assert.equal(out.resubmittedSnapshot.decision, null);
    assert.equal(out.stillPending.length, 1);
    assert.equal(out.stalePanel.error, 'stale');
    assert.equal(out.approved.application.status, 'approved');
    assert.equal(out.duplicateDecision.error, 'already-reviewed');
    assert.match(out.confession.confession.id, /^CONF-[A-F0-9]{8}$/);
    assert.equal(out.confessionOtherGuild.error, 'not-found');
    assert.equal(out.publishingSnapshot.status, 'publishing');
    assert.equal(out.published.confession.status, 'published');
    assert.equal(out.duplicateReview.error, 'already-reviewed');
    assert.equal(out.confession.confession.userId, 'member-2');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
