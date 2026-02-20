import { SlashCommandBuilder } from 'discord.js';
import { createEmbed } from '../embeds';

export const helpCmd = new SlashCommandBuilder()
  .setName('help')
  .setDescription('List all available commands and bot info')
  .toJSON();

export function handleHelp(prefix = '>') {
  return createEmbed({
    title: '📚 Command Reference',
    description: `Use \`/\` for slash commands or \`${prefix}\` for prefix (e.g. \`${prefix}balance\`).`,
    color: 'primary',
    fields: [
      { name: 'Moderation', value: '`/kick` `/ban` `/mute` `/unmute` `/addrole` `/removerole`', inline: false },
      { name: 'Leveling', value: '`/rank` `/leaderboard`', inline: false },
      { name: 'Economy', value: '`/balance` `/pay` `/rob` `/work` `/shop` `/inventory` `/buy` `/cointop`', inline: false },
      { name: 'Minigames', value: '`/slots` `/daily` `/fish` `/trivia` `/puzzle` `/rps` `/dab` `/fortune`', inline: false },
      { name: 'Fun', value: '`/joke` `/meme` `/8ball` `/fact` `/compliment` `/insult`', inline: false },
      { name: 'Utilities', value: '`/serverinfo` `/userinfo` `/remind`', inline: false },
      { name: 'Configuration', value: '`/config` — Server admins configure settings.', inline: false },
    ],
    footer: `Prefix: ${prefix} | Use / for slash commands with auto-complete.`,
  });
}
