export function validateLfgPost(game, title, slots) {
  return typeof game === 'string' && game.trim().length >= 2 && game.trim().length <= 40
    && typeof title === 'string' && title.trim().length >= 3 && title.trim().length <= 80
    && Number.isInteger(slots) && slots >= 2 && slots <= 20;
}
export function canJoinLfgPost(post, userId) {
  return Boolean(post && post.status === 'open' && !isLfgExpired(post) && !post.players.includes(userId) && post.players.length < post.slots);
}

export function isLfgExpired(post, now = Date.now()) {
  return Boolean(post && Number.isFinite(post.expiresAt) && post.expiresAt <= now);
}
