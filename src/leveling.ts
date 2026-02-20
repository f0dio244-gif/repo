import type { DbLike } from './database';
import { getGuildConfig } from './config';

/** XP required for level N: 100 * N^1.5 (rounded) */
export function xpForLevel(level: number): number {
  return Math.floor(100 * Math.pow(level, 1.5));
}

/** Total XP needed to reach level (sum of all previous levels) */
export function totalXpForLevel(level: number): number {
  let total = 0;
  for (let i = 1; i < level; i++) {
    total += xpForLevel(i);
  }
  return total;
}

/** Level from total XP */
export function levelFromXp(xp: number): number {
  let level = 1;
  let total = 0;
  while (total + xpForLevel(level) <= xp) {
    total += xpForLevel(level);
    level++;
  }
  return level;
}

/** XP progress within current level (0 to xpForLevel(level)) */
export function xpProgressInLevel(xp: number): number {
  const level = levelFromXp(xp);
  const totalForPrevLevels = totalXpForLevel(level);
  return xp - totalForPrevLevels;
}

export function addXp(db: DbLike, guildId: string, userId: string, amount: number): { newXp: number; leveledUp: boolean; newLevel: number } {
  const config = getGuildConfig(db, guildId);
  if (!config.xpEnabled) return { newXp: 0, leveledUp: false, newLevel: 1 };

  const now = Date.now();
  const row = db.prepare('SELECT xp, last_xp_at FROM user_xp WHERE guild_id = ? AND user_id = ?').get(guildId, userId) as { xp: number; last_xp_at: number } | undefined;

  if (row && now - row.last_xp_at < config.xpCooldownMs) {
    return { newXp: row.xp, leveledUp: false, newLevel: levelFromXp(row.xp) };
  }

  const prevXp = row?.xp ?? 0;
  const prevLevel = levelFromXp(prevXp);
  const newXp = prevXp + amount;
  const newLevel = levelFromXp(newXp);
  const leveledUp = newLevel > prevLevel;

  db.prepare(`
    INSERT INTO user_xp (guild_id, user_id, xp, last_xp_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(guild_id, user_id) DO UPDATE SET xp = excluded.xp, last_xp_at = excluded.last_xp_at
  `).run(guildId, userId, newXp, now);

  return { newXp, leveledUp, newLevel };
}

export function getRank(db: DbLike, guildId: string, userId: string): number | null {
  const rows = db.prepare(`
    SELECT user_id FROM user_xp WHERE guild_id = ? ORDER BY xp DESC
  `).all(guildId) as { user_id: string }[];
  const idx = rows.findIndex(r => r.user_id === userId);
  return idx === -1 ? null : idx + 1;
}

export function getLeaderboard(db: DbLike, guildId: string, limit: number, offset: number): { userId: string; xp: number; level: number }[] {
  const rows = db.prepare(`
    SELECT user_id, xp FROM user_xp WHERE guild_id = ? ORDER BY xp DESC LIMIT ? OFFSET ?
  `).all(guildId, limit, offset) as { user_id: string; xp: number }[];
  return rows.map(r => ({
    userId: r.user_id,
    xp: r.xp,
    level: levelFromXp(r.xp),
  }));
}

export function getTotalUsers(db: DbLike, guildId: string): number {
  const row = db.prepare('SELECT COUNT(*) as c FROM user_xp WHERE guild_id = ?').get(guildId) as { c: number };
  return row.c;
}
