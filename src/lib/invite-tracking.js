export function normalizeInviteSnapshot(invites) {
  const rows = invites instanceof Map ? [...invites.values()] : Array.isArray(invites) ? invites : [...(invites?.values?.() ?? [])];
  return new Map(rows.filter(invite => invite?.code).map(invite => [invite.code, {
    code: invite.code,
    uses: Number.isFinite(invite.uses) ? invite.uses : 0,
    inviterId: invite.inviter?.id ?? invite.inviterId ?? null,
  }]));
}

export function detectUsedInvite(previous, current) {
  const before = previous instanceof Map ? previous : normalizeInviteSnapshot(previous);
  const after = current instanceof Map ? current : normalizeInviteSnapshot(current);
  const increased = [];
  for (const [code, invite] of after) {
    const oldUses = before.get(code)?.uses ?? 0;
    if (invite.uses > oldUses) increased.push({ ...invite, delta: invite.uses - oldUses });
  }
  if (increased.length === 1) return { status: 'matched', invite: increased[0] };
  if (increased.length > 1) return { status: 'ambiguous', invite: null, candidates: increased.length };
  return { status: 'unknown', invite: null, candidates: 0 };
}
