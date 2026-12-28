export function validateEventDetails(name, description, startsAt, capacity, reminderMinutes = 15, now = Date.now()) {
  return typeof name === 'string' && name.trim().length >= 3 && name.trim().length <= 80
    && typeof description === 'string' && description.trim().length <= 1000
    && Number.isFinite(startsAt) && startsAt > now
    && Number.isInteger(capacity) && capacity >= 0 && capacity <= 500
    && [0, 5, 15, 30, 60, 1440].includes(reminderMinutes);
}

export function joinEventState(event, userId) {
  if (!event || event.status !== 'scheduled') return { error: 'not-open' };
  if (!userId || event.attendees.includes(userId) || event.waitlist.includes(userId)) return { error: 'already-joined' };
  if (event.capacity > 0 && event.attendees.length >= event.capacity) {
    event.waitlist.push(userId);
    return { event, waitlisted: true };
  }
  event.attendees.push(userId);
  return { event, waitlisted: false };
}

export function leaveEventState(event, userId) {
  if (!event || event.status !== 'scheduled') return { error: 'not-open' };
  const attendeeIndex = event.attendees.indexOf(userId);
  if (attendeeIndex >= 0) {
    event.attendees.splice(attendeeIndex, 1);
    const promoted = event.waitlist.shift() || null;
    if (promoted) event.attendees.push(promoted);
    return { event, promoted, leftWaitlist: false };
  }
  const waitlistIndex = event.waitlist.indexOf(userId);
  if (waitlistIndex >= 0) {
    event.waitlist.splice(waitlistIndex, 1);
    return { event, promoted: null, leftWaitlist: true };
  }
  return { error: 'not-joined' };
}

export function markEventAttendanceState(event, userId, attended) {
  if (!event || !['scheduled', 'completed'].includes(event.status)) return { error: 'not-found' };
  if (!event.attendees.includes(userId)) return { error: 'not-attendee' };
  event.attendance[userId] = Boolean(attended);
  return { event };
}
