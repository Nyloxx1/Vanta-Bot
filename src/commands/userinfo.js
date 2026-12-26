import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, UserSelectMenuBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

export const data = new SlashCommandBuilder()
  .setName('userinfo')
  .setDescription('Show detailed information about a server member.');

function buildUserInfo(user, member, guild) {
  const created = Math.floor(user.createdTimestamp / 1000);
  const joined = member?.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;
  const roles = member ? member.roles.cache.filter(role => role.id !== guild.id).sort((a, b) => b.position - a.position) : [];
  const roleText = roles.map(role => role.toString()).join(', ');
  const permissions = member ? member.permissions.toArray().slice(0, 12).map(value => value.toLowerCase().replaceAll('_', ' ')).join(', ') : 'Not a server member';
  const embed = new EmbedBuilder()
    .setColor(member?.displayColor || 0x9B6DFF)
    .setAuthor({ name: 'VANTA • Member profile' })
    .setTitle(user.tag || user.username)
    .setThumbnail(user.displayAvatarURL({ size: 512 }))
    .addFields(
      { name: '🆔 User ID', value: '`' + user.id + '`', inline: true },
      { name: '🤖 Account type', value: user.bot ? 'Bot account' : 'User account', inline: true },
      { name: '📅 Account created', value: '<t:' + created + ':F>\n<t:' + created + ':R>', inline: true },
      { name: '📥 Joined this server', value: joined ? '<t:' + joined + ':F>\n<t:' + joined + ':R>' : 'Not a member', inline: true },
      { name: '🏷️ Server nickname', value: member?.nickname || 'No nickname set', inline: true },
      { name: '🎭 Highest role', value: member?.roles.highest?.toString() || 'None', inline: true },
      { name: '📚 Roles (' + (roles.size ?? roles.length) + ')', value: roleText.slice(0, 1000) || 'No extra roles' },
      { name: '🔐 Key permissions', value: permissions || 'No special permissions' },
      { name: '⏳ Timeout', value: member?.communicationDisabledUntilTimestamp ? '<t:' + Math.floor(member.communicationDisabledUntilTimestamp / 1000) + ':R>' : 'Not timed out', inline: true },
      { name: '🚀 Server boost', value: member?.premiumSinceTimestamp ? '<t:' + Math.floor(member.premiumSinceTimestamp / 1000) + ':R>' : 'Not boosting', inline: true },
      { name: '✅ Verification', value: member?.pending ? 'Membership screening pending' : member ? 'Screening complete' : 'Not applicable', inline: true }
    )
    .setFooter({ text: 'Member data is based on the current server.' })
    .setTimestamp();
  if (user.bannerURL()) embed.setImage(user.bannerURL({ size: 1024 }));
  return embed;
}

export async function execute(interaction) {
  const row = new ActionRowBuilder().addComponents(
    new UserSelectMenuBuilder().setCustomId('vanta:userinfo:select').setPlaceholder('Choose a server member').setMinValues(1).setMaxValues(1)
  );
  const self = new ButtonBuilder().setCustomId('vanta:userinfo:self').setLabel('View my profile').setStyle(ButtonStyle.Secondary);
  await interaction.reply({ content: 'Select a member to inspect, or view your own profile.', components: [row, new ActionRowBuilder().addComponents(self)], ephemeral: true });
}

export async function handleComponent(interaction) {
  const userId = interaction.isUserSelectMenu() ? interaction.values[0] : interaction.user.id;
  const user = await interaction.client.users.fetch(userId).catch(() => null);
  if (!user) return interaction.reply({ content: 'I could not load that user. Please try again.', ephemeral: true });
  const member = await interaction.guild.members.fetch(userId).catch(() => null);
  await interaction.update({ content: null, embeds: [buildUserInfo(user, member, interaction.guild)], components: [] });
}
