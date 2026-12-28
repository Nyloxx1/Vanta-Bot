import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('social posts and reports are guild-scoped and duplicate reports are rejected', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-social-'));
  const script = `
    import { loadStore, createSocialPost, getSocialPosts, reportSocialPost, removeSocialPost, getSocialPost } from './src/lib/store.js';
    await loadStore();
    const post = await createSocialPost({ guildId: 'guild-a', userId: 'author', channelId: 'channel-a', content: 'Hello community!' });
    const isolated = getSocialPost('guild-b', post.id);
    const self = await reportSocialPost('guild-a', post.id, 'author');
    const first = await reportSocialPost('guild-a', post.id, 'member-1');
    const duplicate = await reportSocialPost('guild-a', post.id, 'member-1');
    const otherGuild = await reportSocialPost('guild-b', post.id, 'member-2');
    const removed = await removeSocialPost('guild-a', post.id, 'moderator');
    const afterRemoval = getSocialPosts('guild-a');
    process.stdout.write(JSON.stringify({ post, isolated, self, first, duplicate, otherGuild, removed, afterRemoval }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.isolated, null);
    assert.equal(out.self.error, 'self-report');
    assert.equal(out.first.reports, 1);
    assert.equal(out.duplicate.error, 'duplicate');
    assert.equal(out.otherGuild.error, 'not-found');
    assert.equal(out.removed.post.status, 'removed');
    assert.equal(out.afterRemoval.length, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
