import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'data', 'bot.db');
const DATA_DIR = path.dirname(DB_PATH);

/** Compatibility layer: sql.js Database with better-sqlite3-style prepare() API */
export interface DbLike {
  prepare(sql: string): {
    get: (...params: unknown[]) => Record<string, unknown> | undefined;
    run: (...params: unknown[]) => void;
    all: (...params: unknown[]) => Record<string, unknown>[];
  };
  exec(sql: string): void;
}

function wrapSqlJs(native: import('sql.js').SqlJsDatabase): DbLike {
  return {
    prepare(sql: string) {
      return {
        get: (...params: unknown[]) => {
          const stmt = native.prepare(sql);
          stmt.bind(params as (string | number)[]);
          const row = stmt.step() ? stmt.getAsObject() : undefined;
          stmt.free();
          return row as Record<string, unknown> | undefined;
        },
        run: (...params: unknown[]) => {
          const stmt = native.prepare(sql);
          stmt.bind(params as (string | number)[]);
          stmt.step();
          stmt.free();
        },
        all: (...params: unknown[]) => {
          const stmt = native.prepare(sql);
          stmt.bind(params as (string | number)[]);
          const rows: Record<string, unknown>[] = [];
          while (stmt.step()) rows.push(stmt.getAsObject() as Record<string, unknown>);
          stmt.free();
          return rows;
        },
      };
    },
    exec(sql: string) {
      native.exec(sql);
    },
  };
}

let db: DbLike | null = null;

function saveDb(native: import('sql.js').SqlJsDatabase) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const data = native.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  } catch (e) {
    console.error('Failed to save database:', e);
  }
}

export async function initDatabase(): Promise<DbLike> {
  if (db) return db;

  const SQL = await initSqlJs();
  let native: import('sql.js').SqlJsDatabase;

  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    native = new SQL.Database(buffer as ArrayLike<number>);
  } else {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    native = new SQL.Database();
  }

  db = wrapSqlJs(native);
  (db as unknown as { _native: import('sql.js').SqlJsDatabase })._native = native;

  // Initialize schema
  db.exec(`
    CREATE TABLE IF NOT EXISTS guild_config (
      guild_id TEXT PRIMARY KEY,
      prefix TEXT DEFAULT '!',
      log_channel_id TEXT,
      muted_role_id TEXT,
      level_channel_id TEXT,
      xp_enabled INTEGER DEFAULT 1,
      xp_per_message INTEGER DEFAULT 15,
      xp_cooldown_ms INTEGER DEFAULT 60000,
      welcome_channel_id TEXT,
      created_at INTEGER DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER DEFAULT (strftime('%s', 'now'))
    );

    CREATE TABLE IF NOT EXISTS user_xp (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      xp INTEGER DEFAULT 0,
      last_xp_at INTEGER DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_user_xp_leaderboard ON user_xp(guild_id, xp DESC);

    CREATE TABLE IF NOT EXISTS mutes (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      reason TEXT,
      mod_id TEXT,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      content TEXT NOT NULL,
      remind_at INTEGER NOT NULL,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    );

    CREATE INDEX IF NOT EXISTS idx_reminders_time ON reminders(remind_at);

    CREATE TABLE IF NOT EXISTS user_coins (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      coins INTEGER DEFAULT 0,
      bank INTEGER DEFAULT 0,
      last_daily INTEGER DEFAULT 0,
      last_work INTEGER DEFAULT 0,
      last_rob INTEGER DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS shop_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      price INTEGER NOT NULL,
      emoji TEXT NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS user_inventory (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      quantity INTEGER DEFAULT 1,
      PRIMARY KEY (guild_id, user_id, item_id)
    );
  `);

  const shopCount = db.prepare('SELECT COUNT(*) as c FROM shop_items').get() as { c: number };
  if (shopCount.c === 0) {
    const items = [
      ['hat', 'Lucky Hat', 500, '🎩', 'A fancy hat. +5% slot winnings.'],
      ['fish_rod', 'Golden Rod', 1000, '🎣', 'Better fishing luck.'],
      ['lucky_coin', 'Lucky Coin', 250, '🪙', 'Small chance for bonus on daily.'],
      ['treasure', 'Treasure Chest', 2000, '📦', 'Cosmetic. Display in inventory.'],
      ['star', 'Shooting Star', 750, '⭐', 'Cosmetic. Makes you shine.'],
    ];
    for (const [id, name, price, emoji, desc] of items) {
      db.prepare('INSERT OR IGNORE INTO shop_items (id, name, price, emoji, description) VALUES (?, ?, ?, ?, ?)').run(id, name, price, emoji, desc);
    }
  }

  saveDb(native);

  setInterval(() => {
    const n = (db as unknown as { _native?: import('sql.js').SqlJsDatabase })._native;
    if (n) saveDb(n);
  }, 60000);

  return db;
}

export function getDb(): DbLike {
  if (!db) throw new Error('Database not initialized. Call initDatabase() first.');
  return db;
}

export default { initDatabase, getDb };
