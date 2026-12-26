import { Client, Collection, Events, GatewayIntentBits } from 'discord.js';
import { readdir } from 'node:fs/promises';
import { config } from './config.js';
import { logger } from './logger.js';
import { loadStore } from './lib/store.js';

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.commands = new Collection();

async function loadCommands() {
  const files = (await readdir(new URL('./commands/', import.meta.url))).filter((file) => file.endsWith('.js'));
  for (const file of files) {
    const command = await import(new URL(`./commands/${file}`, import.meta.url));
    if (!command.data?.name || typeof command.execute !== 'function') {
      logger.warn('Skipping invalid command module', { file });
      continue;
    }
    client.commands.set(command.data.name, command);
    logger.info('Loaded command', { name: command.data.name });
  }
}

client.once(Events.ClientReady, (readyClient) => {
  logger.info('VANTA is online', { tag: readyClient.user.tag, guilds: readyClient.guilds.cache.size });
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = client.commands.get(interaction.commandName);
  if (!command) {
    await interaction.reply({ content: 'That command is not available yet.', ephemeral: true });
    return;
  }
  try {
    await command.execute(interaction, client);
  } catch (error) {
    logger.error('Command execution failed', { command: interaction.commandName, error: error instanceof Error ? error.message : String(error) });
    const response = { content: 'Something went wrong while running that command.', ephemeral: true };
    if (interaction.replied || interaction.deferred) await interaction.followUp(response);
    else await interaction.reply(response);
  }
});

await loadStore();
await loadCommands();
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    logger.info('Shutting down VANTA', { signal });
    client.destroy();
    process.exit(0);
  });
}
await client.login(config.token);
