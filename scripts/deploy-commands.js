import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { readdir } from 'node:fs/promises';

const { DISCORD_TOKEN: token, DISCORD_CLIENT_ID: clientId, DISCORD_GUILD_ID: guildId } = process.env;
if (!token || !clientId) throw new Error('Set DISCORD_TOKEN and DISCORD_CLIENT_ID in your .env file.');

const commandFiles = (await readdir(new URL('../src/commands/', import.meta.url))).filter((file) => file.endsWith('.js'));
const commands = [];
for (const file of commandFiles) {
  const command = await import(new URL(`../src/commands/${file}`, import.meta.url));
  if (command.data) commands.push(command.data.toJSON());
}

const rest = new REST({ version: '10' }).setToken(token);
const route = guildId ? Routes.applicationGuildCommands(clientId, guildId) : Routes.applicationCommands(clientId);
await rest.put(route, { body: commands });
console.log(`Registered ${commands.length} VANTA command(s) ${guildId ? 'for development server' : 'globally'}.`);
