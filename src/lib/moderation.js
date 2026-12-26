export function moderatorCanAct(interaction, target) {
  if (!target) return true;
  if (target.id === interaction.guild.ownerId) return false;
  if (interaction.user.id === interaction.guild.ownerId) return true;
  const moderator = interaction.member;
  return Boolean(moderator?.roles?.highest && moderator.roles.highest.comparePositionTo(target.roles.highest) > 0);
}

export function isSelfOrBot(interaction, targetId) {
  return targetId === interaction.user.id || targetId === interaction.client.user.id;
}
