import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
export const data = new SlashCommandBuilder().setName('poll').setDescription('Create a reaction poll.').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
 .addStringOption(o=>o.setName('question').setDescription('Poll question').setMaxLength(250).setRequired(true))
 .addStringOption(o=>o.setName('option1').setDescription('First option').setMaxLength(80).setRequired(true))
 .addStringOption(o=>o.setName('option2').setDescription('Second option').setMaxLength(80).setRequired(true))
 .addStringOption(o=>o.setName('option3').setDescription('Optional third option').setMaxLength(80))
 .addStringOption(o=>o.setName('option4').setDescription('Optional fourth option').setMaxLength(80));
export async function execute(interaction) {
 const question=interaction.options.getString('question');
 const options=[1,2,3,4].map(n=>interaction.options.getString(`option${n}`)).filter(Boolean);
 const emojis=['1️⃣','2️⃣','3️⃣','4️⃣'];
 const embed=new EmbedBuilder().setColor(0x9B6DFF).setTitle('📊 '+question).setDescription(options.map((v,i)=>`${emojis[i]} ${v}`).join('\n')).setFooter({text:`Poll by ${interaction.user.tag}`}).setTimestamp();
 const msg=await interaction.channel.send({embeds:[embed]});
 for(let i=0;i<options.length;i++) await msg.react(emojis[i]);
 await interaction.reply({content:'Poll created!',ephemeral:true});
}
