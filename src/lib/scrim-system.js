export const SCRIM_FORMATS = Object.freeze(['BO1', 'BO3', 'BO5']);

export function validateScrimSchedule(input, now = Date.now()) {
  if (!input || typeof input !== 'object') return { ok: false, reason: 'input' };
  if (typeof input.game !== 'string' || input.game.trim().length < 2 || input.game.trim().length > 40) return { ok: false, reason: 'game' };
  if (!SCRIM_FORMATS.includes(input.format)) return { ok: false, reason: 'format' };
  if (!Number.isSafeInteger(input.startsAt) || input.startsAt <= now || input.startsAt > now + 180 * 24 * 60 * 60 * 1000) return { ok: false, reason: 'starts-at' };
  return { ok: true };
}

