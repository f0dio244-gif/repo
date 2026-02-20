export interface GuildConfig {
  guildId: string;
  prefix: string;
  logChannelId: string | null;
  mutedRoleId: string | null;
  levelChannelId: string | null;
  xpEnabled: boolean;
  xpPerMessage: number;
  xpCooldownMs: number;
  welcomeChannelId: string | null;
}

const defaultConfig: Omit<GuildConfig, 'guildId'> = {
  prefix: '>',
  logChannelId: null,
  mutedRoleId: null,
  levelChannelId: null,
  xpEnabled: true,
  xpPerMessage: 15,
  xpCooldownMs: 60000,
  welcomeChannelId: null,
};

export function getGuildConfig(db: import('./database').DbLike, guildId: string): GuildConfig {
  const row = db.prepare('SELECT * FROM guild_config WHERE guild_id = ?').get(guildId) as Record<string, unknown> | undefined;
  
  if (!row) {
    db.prepare(`
      INSERT INTO guild_config (guild_id) VALUES (?)
    `).run(guildId);
    return { guildId, ...defaultConfig };
  }

  return {
    guildId,
    prefix: (row.prefix as string) ?? defaultConfig.prefix,
    logChannelId: (row.log_channel_id as string) || null,
    mutedRoleId: (row.muted_role_id as string) || null,
    levelChannelId: (row.level_channel_id as string) || null,
    xpEnabled: (row.xp_enabled as number) === 1,
    xpPerMessage: (row.xp_per_message as number) ?? defaultConfig.xpPerMessage,
    xpCooldownMs: (row.xp_cooldown_ms as number) ?? defaultConfig.xpCooldownMs,
    welcomeChannelId: (row.welcome_channel_id as string) || null,
  };
}

export function updateGuildConfig(
  db: import('./database').DbLike,
  guildId: string,
  updates: Partial<Omit<GuildConfig, 'guildId'>>
) {
  const keys = Object.keys(updates) as (keyof typeof updates)[];
  if (keys.length === 0) return;

  // Ensure guild row exists
  db.prepare('INSERT OR IGNORE INTO guild_config (guild_id) VALUES (?)').run(guildId);

  const setClause = keys.map(k => {
    const dbKey = k.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
    return `${dbKey} = ?`;
  }).join(', ');
  const values = keys.map(k => {
    const v = updates[k];
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v ?? null;
  });

  db.prepare(`
    UPDATE guild_config SET ${setClause}, updated_at = strftime('%s', 'now') WHERE guild_id = ?
  `).run(...values, guildId);
}
