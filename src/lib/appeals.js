export function validateAppealReason(value) {
  return typeof value === 'string' && value.trim().length >= 20 && value.trim().length <= 1000;
}
export function isAppealPending(appeal) {
  return Boolean(appeal && appeal.status === 'pending');
}
export function canSubmitAppeal(userId, appeals) {
  return !appeals.some(appeal => appeal.userId === userId && appeal.status === 'pending');
}
