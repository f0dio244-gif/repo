import { EmbedBuilder } from 'discord.js';

const COLORS = {
  primary: 0x5865f2,    // Discord blurple
  success: 0x57f287,    // Green
  warning: 0xfee75c,    // Yellow
  error: 0xed4245,      // Red
  info: 0x5865f2,
} as const;

export function createEmbed(options: {
  title?: string;
  description?: string;
  color?: keyof typeof COLORS | number;
  fields?: { name: string; value: string; inline?: boolean }[];
  thumbnail?: string;
  image?: string;
  footer?: string;
  timestamp?: boolean;
}) {
  const embed = new EmbedBuilder()
    .setColor(typeof options.color === 'number' ? options.color : (COLORS[options.color ?? 'primary']));
  if (options.timestamp !== false) embed.setTimestamp();

  if (options.title) embed.setTitle(options.title);
  if (options.description) embed.setDescription(options.description);
  if (options.fields?.length) embed.addFields(options.fields);
  if (options.thumbnail) embed.setThumbnail(options.thumbnail);
  if (options.image) embed.setImage(options.image);
  if (options.footer) embed.setFooter({ text: options.footer });

  return embed;
}

export function successEmbed(title: string, description: string) {
  return createEmbed({ title: `✓ ${title}`, description, color: 'success' });
}

export function errorEmbed(title: string, description: string) {
  return createEmbed({ title: `✗ ${title}`, description, color: 'error' });
}

export function levelUpEmbed(userTag: string, level: number, avatarUrl?: string) {
  return createEmbed({
    title: '🎉 Level Up!',
    description: `**${userTag}** has reached **Level ${level}**!\n\nKeep chatting to earn more XP and climb the leaderboard.`,
    color: 'success',
    thumbnail: avatarUrl,
    footer: `Congratulations on your achievement!`,
  });
}

export function leaderboardEmbed(
  title: string,
  entries: { rank: number; tag: string; level: number; xp: number }[],
  page: number,
  totalPages: number
) {
  const description = entries.length === 0
    ? '*No one has earned XP yet. Start chatting!*'
    : entries
        .map(
          (e) =>
            `**${e.rank}.** ${e.tag} — Level **${e.level}** (${e.xp.toLocaleString()} XP)`
        )
        .join('\n');

  return createEmbed({
    title: `📊 ${title}`,
    description,
    color: 'primary',
    footer: `Page ${page}/${totalPages}`,
  });
}

export { COLORS };
