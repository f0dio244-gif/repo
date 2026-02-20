import type { DbLike } from './database';

export function getCoins(db: DbLike, guildId: string, userId: string): { coins: number; bank: number } {
  const row = db.prepare('SELECT coins, bank FROM user_coins WHERE guild_id = ? AND user_id = ?').get(guildId, userId) as { coins: number; bank: number } | undefined;
  return row ? { coins: row.coins, bank: row.bank } : { coins: 0, bank: 0 };
}

export function addCoins(db: DbLike, guildId: string, userId: string, amount: number, toBank = false): number {
  ensureUser(db, guildId, userId);
  if (toBank) {
    db.prepare('UPDATE user_coins SET bank = bank + ? WHERE guild_id = ? AND user_id = ?').run(amount, guildId, userId);
  } else {
    db.prepare('UPDATE user_coins SET coins = coins + ? WHERE guild_id = ? AND user_id = ?').run(amount, guildId, userId);
  }
  const row = db.prepare('SELECT coins, bank FROM user_coins WHERE guild_id = ? AND user_id = ?').get(guildId, userId) as { coins: number; bank: number };
  return toBank ? row.bank : row.coins;
}

export function setCoins(db: DbLike, guildId: string, userId: string, amount: number, toBank = false): void {
  ensureUser(db, guildId, userId);
  if (toBank) {
    db.prepare('UPDATE user_coins SET bank = ? WHERE guild_id = ? AND user_id = ?').run(amount, guildId, userId);
  } else {
    db.prepare('UPDATE user_coins SET coins = ? WHERE guild_id = ? AND user_id = ?').run(amount, guildId, userId);
  }
}

export function transferCoins(db: DbLike, guildId: string, fromId: string, toId: string, amount: number): boolean {
  const from = getCoins(db, guildId, fromId);
  if (from.coins < amount || amount <= 0) return false;
  setCoins(db, guildId, fromId, from.coins - amount);
  addCoins(db, guildId, toId, amount);
  return true;
}

export function robCoins(db: DbLike, guildId: string, robberId: string, victimId: string, amount: number): { success: boolean; stolen: number } {
  const victim = getCoins(db, guildId, victimId);
  if (victim.coins < amount || amount <= 0) return { success: false, stolen: 0 };
  const rob = getCoins(db, guildId, robberId);
  setCoins(db, guildId, victimId, victim.coins - amount);
  addCoins(db, guildId, robberId, amount);
  return { success: true, stolen: amount };
}

function ensureUser(db: DbLike, guildId: string, userId: string) {
  db.prepare('INSERT OR IGNORE INTO user_coins (guild_id, user_id) VALUES (?, ?)').run(guildId, userId);
}

export function setLastDaily(db: DbLike, guildId: string, userId: string): void {
  ensureUser(db, guildId, userId);
  db.prepare('UPDATE user_coins SET last_daily = strftime(\'%s\', \'now\') WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
}

export function getLastDaily(db: DbLike, guildId: string, userId: string): number {
  const row = db.prepare('SELECT last_daily FROM user_coins WHERE guild_id = ? AND user_id = ?').get(guildId, userId) as { last_daily: number } | undefined;
  return row?.last_daily ?? 0;
}

export function setLastWork(db: DbLike, guildId: string, userId: string): void {
  ensureUser(db, guildId, userId);
  db.prepare('UPDATE user_coins SET last_work = strftime(\'%s\', \'now\') WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
}

export function getLastWork(db: DbLike, guildId: string, userId: string): number {
  const row = db.prepare('SELECT last_work FROM user_coins WHERE guild_id = ? AND user_id = ?').get(guildId, userId) as { last_work: number } | undefined;
  return row?.last_work ?? 0;
}

export function setLastRob(db: DbLike, guildId: string, userId: string): void {
  ensureUser(db, guildId, userId);
  db.prepare('UPDATE user_coins SET last_rob = strftime(\'%s\', \'now\') WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
}

export function getLastRob(db: DbLike, guildId: string, userId: string): number {
  const row = db.prepare('SELECT last_rob FROM user_coins WHERE guild_id = ? AND user_id = ?').get(guildId, userId) as { last_rob: number } | undefined;
  return row?.last_rob ?? 0;
}

export function getCoinsLeaderboard(db: DbLike, guildId: string, limit: number, offset: number): { userId: string; coins: number; bank: number }[] {
  const rows = db.prepare(`
    SELECT user_id, coins, bank FROM user_coins WHERE guild_id = ? ORDER BY (coins + bank) DESC LIMIT ? OFFSET ?
  `).all(guildId, limit, offset) as { user_id: string; coins: number; bank: number }[];
  return rows.map(r => ({ userId: r.user_id, coins: r.coins, bank: r.bank }));
}

export function getShopItems(db: DbLike): { id: string; name: string; price: number; emoji: string; description: string | null }[] {
  return db.prepare('SELECT id, name, price, emoji, description FROM shop_items').all() as { id: string; name: string; price: number; emoji: string; description: string | null }[];
}

export function buyItem(db: DbLike, guildId: string, userId: string, itemId: string): boolean {
  const item = db.prepare('SELECT id, price FROM shop_items WHERE id = ?').get(itemId) as { id: string; price: number } | undefined;
  if (!item) return false;
  const { coins } = getCoins(db, guildId, userId);
  if (coins < item.price) return false;
  setCoins(db, guildId, userId, coins - item.price);
  const inv = db.prepare('SELECT quantity FROM user_inventory WHERE guild_id = ? AND user_id = ? AND item_id = ?').get(guildId, userId, itemId) as { quantity: number } | undefined;
  if (inv) {
    db.prepare('UPDATE user_inventory SET quantity = quantity + 1 WHERE guild_id = ? AND user_id = ? AND item_id = ?').run(guildId, userId, itemId);
  } else {
    db.prepare('INSERT INTO user_inventory (guild_id, user_id, item_id, quantity) VALUES (?, ?, ?, 1)').run(guildId, userId, itemId);
  }
  return true;
}

export function getInventory(db: DbLike, guildId: string, userId: string): { itemId: string; name: string; emoji: string; quantity: number }[] {
  const rows = db.prepare(`
    SELECT i.item_id, s.name, s.emoji, i.quantity FROM user_inventory i
    JOIN shop_items s ON s.id = i.item_id
    WHERE i.guild_id = ? AND i.user_id = ?
  `).all(guildId, userId) as { item_id: string; name: string; emoji: string; quantity: number }[];
  return rows.map(r => ({ itemId: r.item_id, name: r.name, emoji: r.emoji, quantity: r.quantity }));
}
