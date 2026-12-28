import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCustomCommand, renderCustomCommand } from '../src/lib/custom-commands.js';

test('custom command validation blocks unsafe names, mass mentions and oversized responses', () => {
  assert.equal(validateCustomCommand({ name: 'hello', response: 'Hi {username}' }).ok, true);
  assert.equal(validateCustomCommand({ name: '1hello', response: 'Hi' }).reason, 'name');
  assert.equal(validateCustomCommand({ name: 'hello', response: '@everyone' }).reason, 'mentions');
  assert.equal(validateCustomCommand({ name: 'hello', response: 'x'.repeat(1801) }).reason, 'response');
});

test('custom command rendering supports only the approved placeholders', () => {
  const result = renderCustomCommand('Hi {username} — welcome to {server}! {user} {channel} ({member_count})', {
    username: 'Alex', server: 'Vanta Gaming', user: '<@123>', channel: '<#456>', member_count: 42,
  });
  assert.equal(result, 'Hi Alex — welcome to Vanta Gaming! <@123> <#456> (42)');
  assert.equal(renderCustomCommand('literal {unknown}', {}), 'literal {unknown}');
});

