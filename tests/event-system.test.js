import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEventDetails, joinEventState, leaveEventState, markEventAttendanceState } from '../src/lib/event-system.js';

function fixture() {
  return { status: 'scheduled', capacity: 2, attendees: ['host', 'one'], waitlist: ['two'], attendance: {} };
}

test('event details require a future start, valid capacity and supported reminder', () => {
  assert.equal(validateEventDetails('VANTA Game Night', 'Play together', 5000, 20, 15, 1000), true);
  assert.equal(validateEventDetails('ab', '', 5000, 20, 15, 1000), false);
  assert.equal(validateEventDetails('VANTA Game Night', '', 1000, 20, 15, 1000), false);
  assert.equal(validateEventDetails('VANTA Game Night', '', 5000, 501, 15, 1000), false);
  assert.equal(validateEventDetails('VANTA Game Night', '', 5000, 20, 7, 1000), false);
});

test('event RSVP enforces capacity and places overflow on the waitlist', () => {
  const event = fixture();
  const result = joinEventState(event, 'three');
  assert.equal(result.waitlisted, true);
  assert.deepEqual(event.attendees, ['host', 'one']);
  assert.deepEqual(event.waitlist, ['two', 'three']);
});

test('leaving an event promotes the first waitlisted member', () => {
  const event = fixture();
  const result = leaveEventState(event, 'one');
  assert.equal(result.promoted, 'two');
  assert.deepEqual(event.attendees, ['host', 'two']);
  assert.deepEqual(event.waitlist, []);
});

test('members cannot RSVP twice or leave an event they did not join', () => {
  const event = fixture();
  assert.equal(joinEventState(event, 'host').error, 'already-joined');
  assert.equal(leaveEventState(event, 'unknown').error, 'not-joined');
});

test('attendance can only be recorded for registered attendees', () => {
  const event = fixture();
  assert.equal(markEventAttendanceState(event, 'host', true).error, undefined);
  assert.equal(event.attendance.host, true);
  assert.equal(markEventAttendanceState(event, 'outsider', true).error, 'not-attendee');
});
