const SETUP_ITEMS = [
  { moduleId: 'server-management', key: 'welcomeChannelId', label: 'Welcome channel', description: 'Where new members are welcomed.', type: 'channel' },
  { moduleId: 'server-management', key: 'logChannelId', label: 'Moderation and log channel', description: 'Where moderation and server logs are sent.', type: 'channel' },
  { moduleId: 'server-management', key: 'autoroleRoleId', label: 'Automatic member role', description: 'Role assigned to new members.', type: 'role' },
  { moduleId: 'server-management', key: 'verificationChannelId', label: 'Verification channel', description: 'Channel used by the verification flow.', type: 'channel' },
  { moduleId: 'server-management', key: 'verificationRoleId', label: 'Verified member role', description: 'Role granted after successful verification.', type: 'role' },
  { moduleId: 'community', key: 'suggestionsChannelId', label: 'Suggestions channel', description: 'Where member suggestions are collected.', type: 'channel' },
  { moduleId: 'community', key: 'birthdayChannelId', label: 'Birthday announcements', description: 'Where birthday announcements are posted.', type: 'channel' },
  { moduleId: 'community', key: 'applicationReviewChannelId', label: 'Application review channel', description: 'Private staff queue for member applications.', type: 'channel' },
  { moduleId: 'community', key: 'communityStaffRoleId', label: 'Community staff role', description: 'Role allowed to review applications and confessions.', type: 'role' },
  { moduleId: 'community', key: 'applicationApprovedRoleId', label: 'Application approval role', description: 'Optional role granted after an application is approved.', type: 'role' },
  { moduleId: 'community', key: 'confessionReviewChannelId', label: 'Confession review channel', description: 'Private queue for confession approval.', type: 'channel' },
  { moduleId: 'community', key: 'confessionChannelId', label: 'Confession publication channel', description: 'Where approved anonymous confessions are published.', type: 'channel' },
];

export function getSetupWizardItems(settings = {}) {
  return SETUP_ITEMS.map(item => ({
    ...item,
    configured: Boolean(settings[item.key]),
    value: settings[item.key] ?? null,
  }));
}
