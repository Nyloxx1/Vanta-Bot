import { SlashCommandBuilder } from 'discord.js';
export const data = new SlashCommandBuilder().setName('vanta').setDescription('Find VANTA commands with autocomplete').addStringOption(o => o.setName('command').setDescription('Search for a command').setRequired(true).setAutocomplete(true));
export async function autocomplete(interaction, client) {
  const query = interaction.options.getFocused().toLowerCase().replace(/^\\//, '');
  const names = [...client.commands.values()].map(c => ({ name: c.data.name, description: c.data.description }));
  const scored = names.map(c => ({ ...c, score: similarity(query, c.name) })).filter(c => !query || c.name.includes(query) || c.score >= 0.35).sort((a,b) => b.score-a.score || a.name.localeCompare(b.name)).slice(0,25);
  await interaction.respond(scored.map(c => ({ name: '/'+c.name+' — '+c.description.slice(0,65), value:c.name })));
}
export async function execute(interaction, client) {
  const name = interaction.options.getString('command'); const command = client.commands.get(name);
  if (!command) return interaction.reply({ content: 'I could not find that command. Try /vanta and search again.', ephemeral: true });
  await interaction.reply({ content: '**/'+name+'** — '+command.data.description+'\nUse /'+name+' to run it.', ephemeral: true });
}
function similarity(a,b) { if (!a) return 1; const row=Array.from({length:b.length+1},(_,i)=>i); for(let i=1;i<=a.length;i++){let prev=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const old=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=old;}} return 1-row[b.length]/Math.max(a.length,b.length,1); }
