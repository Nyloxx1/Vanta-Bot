export function matchesBlockedWord(content, word) {
  if (typeof content !== 'string' || typeof word !== 'string' || !word.trim()) return false;
  const normalized = word.trim().toLowerCase();
  const message = content.toLowerCase();
  if (normalized.includes(' ')) return message.includes(normalized);
  return message.split(/[^\p{L}\p{N}_]+/u).includes(normalized);
}
