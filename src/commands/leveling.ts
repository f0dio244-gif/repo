import { SlashCommandBuilder, Client } from 'discord.js';
import { getDb } from '../database';
import {
  levelFromXp,
  xpProgressInLevel,
  xpForLevel,
  getRank,
  getLeaderboard,
  getTotalUsers,
} from '../leveling';
import { createEmbed, leaderboardEmbed } from '../embeds';

const LEADERBOARD_PAGE_SIZE = 10;

export const rankCmd = new SlashCommandBuilder()
  .setName('rank')
  .setDescription('View your or another member\'s rank and level')
  .addUserOption((o) =>
    o.setName('user').setDescription('User to check (default: you)')
  )
  .toJSON();

export const leaderboardCmd = new SlashCommandBuilder()
  .setName('leaderboard')
  .setDescription('View the server XP leaderboard')
  .addIntegerOption((o) =>
    o.setName('page').setDescription('Page number').setMinValue(1)
  )
  .toJSON();

export function handleRank(userId: string, userTag: string, avatarUrl: string | null, guildId: string) {
  const row = getDb().prepare('SELECT xp FROM user_xp WHERE guild_id = ? AND user_id = ?').get(guildId, userId) as { xp: number } | undefined;
  const xp = row?.xp ?? 0;
  const level = levelFromXp(xp);
  const progress = xpProgressInLevel(xp);
  const needed = xpForLevel(level);
  const rank = getRank(getDb(), guildId, userId);
  const total = getTotalUsers(getDb(), guildId);

  const barLength = 10;
  const filled = Math.round((progress / needed) * barLength);
  const bar = '█'.repeat(filled) + '░'.repeat(barLength - filled);

  return createEmbed({
    title: `📊 Rank — ${userTag}`,
    description: `**Level ${level}**\n${bar} ${progress}/${needed} XP\n\n**Total XP:** ${xp.toLocaleString()}\n**Rank:** ${rank ? `#${rank}` : '—'} of ${total}`,
    color: 'primary',
    thumbnail: avatarUrl ?? undefined,
  });
}

export async function handleLeaderboard(client: Client, guildId: string, guildName: string, page: number) {
  const total = getTotalUsers(getDb(), guildId);
  const totalPages = Math.max(1, Math.ceil(total / LEADERBOARD_PAGE_SIZE));
  const p = Math.min(Math.max(1, page), totalPages);
  const offset = (p - 1) * LEADERBOARD_PAGE_SIZE;

  const entries = getLeaderboard(getDb(), guildId, LEADERBOARD_PAGE_SIZE, offset);
  const withTags = await Promise.all(
    entries.map(async (e, i) => {
      try {
        const user = await client.users.fetch(e.userId).catch(() => null);
        return {
          rank: offset + i + 1,
          tag: user?.tag ?? `Unknown#0000`,
          level: e.level,
          xp: e.xp,
        };
      } catch {
        return { rank: offset + i + 1, tag: `Unknown#0000`, level: e.level, xp: e.xp };
      }
    })
  );

  return leaderboardEmbed(`${guildName} Leaderboard`, withTags, p, totalPages);
}
