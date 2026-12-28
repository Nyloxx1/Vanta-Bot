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
