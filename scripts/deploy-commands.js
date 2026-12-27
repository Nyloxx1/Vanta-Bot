import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { readdir } from 'node:fs/promises';
import { GROUPED_COMMAND_NAMES } from '../src/lib/command-groups.js';

const { DISCORD_TOKEN: token, DISCORD_CLIENT_ID: clientId, DISCORD_GUILD_ID: guildId } = process.env;
if (!token || !clientId) throw new Error('Set DISCORD_TOKEN and DISCORD_CLIENT_ID in your .env file.');

const commandFiles = (await readdir(new URL('../src/commands/', import.meta.url)))
  .filter((file) => file.endsWith('.js'))
  .sort((a, b) => a.localeCompare(b));
const commands = [];
const commandNames = new Set();

for (const file of commandFiles) {
  try {
    const command = await import(new URL(`../src/commands/${file}`, import.meta.url));
    if (!command.data?.name || typeof command.execute !== 'function' || typeof command.data.toJSON !== 'function') {
      console.warn(`Skipping invalid command module: ${file}`);
      continue;
    }
    if (!command.isCommandGroup && GROUPED_COMMAND_NAMES.has(command.data.name)) continue;
    if (commandNames.has(command.data.name)) {
      console.warn(`Skipping duplicate command name "/${command.data.name}" from ${file}`);
      continue;
    }
    commands.push(command.data.toJSON());
    commandNames.add(command.data.name);
  } catch (error) {
    console.error(`Could not load command module ${file}; skipping it:`, error instanceof Error ? error.message : String(error));
  }
}

if (!commands.length) throw new Error('No valid VANTA commands were found; nothing was registered.');

const rest = new REST({ version: '10' }).setToken(token);
const route = guildId ? Routes.applicationGuildCommands(clientId, guildId) : Routes.applicationCommands(clientId);
await rest.put(route, { body: commands });
console.log(`Registered ${commands.length} VANTA command(s) ${guildId ? 'for development server' : 'globally'}.`);
