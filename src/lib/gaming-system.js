export function validateTeamDetails(name, tag, maxMembers) {
  return typeof name === 'string' && name.trim().length >= 3 && name.trim().length <= 32
    && typeof tag === 'string' && /^[A-Za-z0-9]{2,5}$/.test(tag)
    && Number.isInteger(maxMembers) && maxMembers >= 2 && maxMembers <= 20;
}

export function validateTournamentSize(size) {
  return [4, 8, 16].includes(size);
}

export function buildTournamentBracket(tournamentId, participants) {
  if (!tournamentId || !Array.isArray(participants) || !validateTournamentSize(participants.length) || new Set(participants).size !== participants.length) {
    throw new Error('A bracket needs 4, 8 or 16 unique participants.');
  }
  const matches = [];
  const rounds = Math.log2(participants.length);
  for (let round = 1; round <= rounds; round++) {
    const count = participants.length / (2 ** round);
    for (let index = 0; index < count; index++) {
      matches.push({
        id: 'R' + round + '-M' + (index + 1),
        round,
        index: index + 1,
        player1: round === 1 ? participants[index * 2] : null,
        player2: round === 1 ? participants[index * 2 + 1] : null,
        winnerId: null,
        pendingResult: null,
      });
    }
  }
  return matches;
}

export function reportMatchResult(matches, matchId, reporterId, winnerId) {
  const updated = matches.map(match => ({ ...match, pendingResult: match.pendingResult ? { ...match.pendingResult } : null }));
  const match = updated.find(item => item.id.toLowerCase() === String(matchId).toLowerCase());
  if (!match || ![match.player1, match.player2].includes(reporterId) || ![match.player1, match.player2].includes(winnerId)) return { error: 'invalid-match' };
  if (match.winnerId) return { error: 'already-decided' };
  if (match.pendingResult) return { error: 'pending-confirmation' };
  match.pendingResult = { winnerId, reportedBy: reporterId };
  return { matches: updated, match: { ...match, pendingResult: { ...match.pendingResult } } };
}

export function confirmMatchResult(matches, matchId, confirmerId) {
  const updated = matches.map(match => ({ ...match, pendingResult: match.pendingResult ? { ...match.pendingResult } : null }));
  const match = updated.find(item => item.id.toLowerCase() === String(matchId).toLowerCase());
  if (!match?.pendingResult) return { error: 'no-pending-result' };
  const opponent = [match.player1, match.player2].find(id => id && id !== match.pendingResult.reportedBy);
  if (confirmerId !== opponent) return { error: 'not-opponent' };
  match.winnerId = match.pendingResult.winnerId;
  match.pendingResult = null;
  const nextRound = updated.find(item => item.round === match.round + 1 && item.index === Math.ceil(match.index / 2));
  const finalRound = Math.max(...updated.map(item => item.round));
  if (nextRound) {
    if (match.index % 2 === 1) nextRound.player1 = match.winnerId;
    else nextRound.player2 = match.winnerId;
  } else if (match.round !== finalRound) {
    return { error: 'invalid-bracket' };
  }
  return { matches: updated, winnerId: match.winnerId, completed: match.round === finalRound };
}
