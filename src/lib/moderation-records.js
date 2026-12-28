export function canRemoveModeratorNote(note, actorId, canManageGuild = false) {
  if (!note || !actorId || note.deletedAt) return false;
  return note.moderatorId === actorId || canManageGuild === true;
}

export function filterModerationCases(entries, filters = {}) {
  const caseId = typeof filters.caseId === 'string' ? filters.caseId.trim().toUpperCase() : '';
  const search = typeof filters.search === 'string' ? filters.search.trim().toLowerCase() : '';
  return entries.filter(entry => {
    if (filters.userId && entry.userId !== filters.userId) return false;
    if (filters.moderatorId && entry.moderatorId !== filters.moderatorId) return false;
    if (filters.type && entry.type !== filters.type) return false;
    if (caseId && entry.caseId?.toUpperCase() !== caseId) return false;
    if (search && !String(entry.reason ?? '').toLowerCase().includes(search)) return false;
    return true;
  }).slice().sort((a, b) => {
    const aTime = Date.parse(a.createdAt) || 0;
    const bTime = Date.parse(b.createdAt) || 0;
    return bTime - aTime;
  });
}

export function softDeleteModeratorNote(note, actorId, canManageGuild = false, deletedAt = new Date().toISOString()) {
  if (!note || note.deletedAt) return { error: 'not-found' };
  if (!canRemoveModeratorNote(note, actorId, canManageGuild)) return { error: 'not-authorized' };
  note.deletedAt = deletedAt;
  note.deletedBy = actorId;
  return { noteId: note.id, deletedAt };
}
