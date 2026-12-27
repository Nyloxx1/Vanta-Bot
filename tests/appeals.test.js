import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAppealReason, isAppealPending, canSubmitAppeal } from '../src/lib/appeals.js';
test('appeal reasons must be meaningful and within the Discord option limit', () => {
  assert.equal(validateAppealReason('This action was applied to the wrong account.'), true);
  assert.equal(validateAppealReason('too short'), false);
  assert.equal(validateAppealReason('x'.repeat(1001)), false);
  assert.equal(validateAppealReason(null), false);
});
test('only one pending appeal per user is allowed', () => {
  const appeals = [{ userId: 'u1', status: 'pending' }, { userId: 'u2', status: 'accepted' }];
  assert.equal(canSubmitAppeal('u1', appeals), false);
  assert.equal(canSubmitAppeal('u2', appeals), true);
  assert.equal(canSubmitAppeal('u3', appeals), true);
});
test('appeal review state is explicit', () => {
  assert.equal(isAppealPending({ status: 'pending' }), true);
  assert.equal(isAppealPending({ status: 'accepted' }), false);
  assert.equal(isAppealPending(null), false);
});
