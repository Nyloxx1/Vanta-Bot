export const DEFAULT_ANALYTICS_RETENTION_DAYS = 30;
export const MIN_ANALYTICS_RETENTION_DAYS = 7;
export const MAX_ANALYTICS_RETENTION_DAYS = 90;

export function validateAnalyticsRetention(days) {
  return Number.isInteger(days)
    && days >= MIN_ANALYTICS_RETENTION_DAYS
    && days <= MAX_ANALYTICS_RETENTION_DAYS;
}

export function calculateServerHealthScore({ warnings = 0, missingPermissions = 0 } = {}) {
  const safeWarnings = Number.isInteger(warnings) && warnings > 0 ? warnings : 0;
  const safeMissing = Number.isInteger(missingPermissions) && missingPermissions > 0 ? missingPermissions : 0;
  return Math.max(0, Math.min(100, 100 - safeWarnings * 10 - safeMissing * 8));
}

export function getUtcDay(timestamp = Date.now()) {
  return new Date(timestamp).toISOString().slice(0, 10);
}
