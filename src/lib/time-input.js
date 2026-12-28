export const DURATION_UNIT_CHOICES = Object.freeze([
  { name: 'Minutes', value: 'minutes' },
  { name: 'Hours', value: 'hours' },
  { name: 'Days', value: 'days' },
]);

const UNIT_MS = Object.freeze({
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
});

export function durationToMs(amount, unit, maxDays = 365) {
  if (!Number.isSafeInteger(amount) || amount < 1 || !Object.hasOwn(UNIT_MS, unit)) return null;
  if (!Number.isSafeInteger(maxDays) || maxDays < 1) return null;
  const duration = amount * UNIT_MS[unit];
  const maximum = maxDays * UNIT_MS.days;
  return Number.isSafeInteger(duration) && duration <= maximum ? duration : null;
}
