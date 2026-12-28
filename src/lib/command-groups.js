import { SlashCommandBuilder, SlashCommandSubcommandBuilder, SlashCommandStringOption, SlashCommandIntegerOption, SlashCommandNumberOption, SlashCommandBooleanOption, SlashCommandUserOption, SlashCommandChannelOption, SlashCommandRoleOption, SlashCommandMentionableOption, SlashCommandAttachmentOption } from 'discord.js';

export const GROUPED_COMMAND_NAMES = new Set([
  'ticket-open-internal','ticket-close','ban','kick','warn','timeout','untimeout','clearwarnings','warnings','modlogs','purge',
  'serverinfo','serverhealth','autorole','setlogs','setwelcome','setsuggestions','setbirthdays','lock','unlock','slowmode',
  'automod','filterword','antinuke','massmention','announce','birthday','remind','suggest','poll','giveaway',
  'rank','leaderboard','balance','daily','work','pay','shop','buy','inventory','pet','history',
  'quests','coinflip','dice','choose','rps','say','avatar','userinfo','embedbuilder','ping','botinfo'
]);
const classes = {3:SlashCommandStringOption,4:SlashCommandIntegerOption,5:SlashCommandBooleanOption,6:SlashCommandUserOption,7:SlashCommandChannelOption,8:SlashCommandRoleOption,9:SlashCommandMentionableOption,10:SlashCommandNumberOption,11:SlashCommandAttachmentOption};
function makeOption(raw) {
  const C = classes[raw.type];
  if (!C) throw new Error('Unsupported option type ' + raw.type + ' for ' + raw.name);
  const option = new C().setName(raw.name).setDescription(raw.description || raw.name).setRequired(Boolean(raw.required));
  if (raw.choices?.length) option.addChoices(...raw.choices);
  if (raw.autocomplete && option.setAutocomplete) option.setAutocomplete(true);
  if (raw.min_length != null && option.setMinLength) option.setMinLength(raw.min_length);
  if (raw.max_length != null && option.setMaxLength) option.setMaxLength(raw.max_length);
  if (raw.min_value != null && option.setMinValue) option.setMinValue(raw.min_value);
  if (raw.max_value != null && option.setMaxValue) option.setMaxValue(raw.max_value);
  if (raw.channel_types?.length && option.setChannelTypes) option.setChannelTypes(...raw.channel_types);
  return option;
}
function nestedOption(interaction, sub, name) {
  return interaction.options.data.find(x => x.name === sub)?.options?.find(x => x.name === name) ?? null;
}
function adaptedOptions(interaction, sub) {
  const resolved = interaction.options.resolved;
  const raw = name => nestedOption(interaction, sub, name);
  const scalar = (name, required) => {
    const item = raw(name);
    if (!item && required) throw new TypeError('Required option "' + name + '" is missing.');
    return item?.value ?? null;
  };
  const entity = (name, collection, required) => {
    const id = scalar(name, required);
    if (id == null) return null;
    const value = resolved?.[collection]?.get(id) ?? null;
    if (!value && required) throw new TypeError('Required option "' + name + '" could not be resolved.');
    return value;
  };
  return {
    data: interaction.options.data,
    getSubcommand: () => sub,
    getString: (name, required=false) => scalar(name, required),
    getInteger: (name, required=false) => scalar(name, required),
    getNumber: (name, required=false) => scalar(name, required),
    getBoolean: (name, required=false) => scalar(name, required),
    getUser: (name, required=false) => entity(name, 'users', required),
    getMember: (name, required=false) => entity(name, 'members', required),
    getRole: (name, required=false) => entity(name, 'roles', required),
    getChannel: (name, required=false) => entity(name, 'channels', required),
    getAttachment: (name, required=false) => entity(name, 'attachments', required),
    getMentionable: (name, required=false) => {
      const id = scalar(name, required);
      return id == null ? null : resolved?.members?.get(id) ?? resolved?.users?.get(id) ?? resolved?.roles?.get(id) ?? null;
    },
    getFocused: () => {
      const item = interaction.options.data.find(x => x.name === sub)?.options?.find(x => x.focused);
      return item ? {name:item.name,value:item.value} : null;
    }
  };
}
export function createCommandGroup(name, description, entries) {
  const data = new SlashCommandBuilder().setName(name).setDescription(description);
  for (const [subName, command] of entries) {
    const json = command.data.toJSON();
    if (json.options?.some(x => x.type === 1 || x.type === 2)) throw new Error('Cannot nest existing subcommands: ' + json.name);
    const sub = new SlashCommandSubcommandBuilder().setName(subName).setDescription(json.description || subName);
    for (const option of json.options || []) {
      const builder = makeOption(option);
      const method = {3:'addStringOption',4:'addIntegerOption',5:'addBooleanOption',6:'addUserOption',7:'addChannelOption',8:'addRoleOption',9:'addMentionableOption',10:'addNumberOption',11:'addAttachmentOption'}[option.type];
      sub[method](builder);
    }
    data.addSubcommand(sub);
  }
  return data;
}
export async function executeGrouped(interaction, client, entries) {
  const sub = interaction.options.getSubcommand();
  const command = entries[sub];
  if (!command) return interaction.reply({content:'Unknown action. Use /help to see available actions.',ephemeral:true});
  const permission = command.data.toJSON().default_member_permissions;
  if (permission && !interaction.memberPermissions?.has(BigInt(permission))) return interaction.reply({content:'You do not have permission to use this action.',ephemeral:true});
  const adapted = new Proxy(interaction, {get(target, key) { return key === 'options' ? adaptedOptions(target, sub) : Reflect.get(target, key, target); }});
  return command.execute(adapted, client);
}
export function collectHandlers(entries) {
  return Object.fromEntries(Object.values(entries).map(command => [command.data.name, command]));
}
