export function moderatorCanAct(interaction, target) {
  if (!target) return true;
  if (target.id === interaction.guild.ownerId) return false;
  if (interaction.user.id === interaction.guild.ownerId) return true;
  const rawRoles = interaction.member?.roles;
  const roles = Array.isArray(rawRoles)
    ? rawRoles.map((id) => interaction.guild.roles.cache.get(id)).filter(Boolean)
    : [...(rawRoles?.cache?.values?.() ?? [])];
  const highest = roles.sort((a, b) => b.position - a.position)[0];
  return Boolean(highest && highest.position > target.roles.highest.position);
}

export function isSelfOrBot(interaction, targetId) {
  return targetId === interaction.user.id || targetId === interaction.client.user.id;
}
