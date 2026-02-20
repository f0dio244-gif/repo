# Discord Utilities Bot

A professional Discord utilities bot with moderation, leveling, and server management—similar to Sound's Utilities. Production-ready for servers with hundreds or thousands of users.

## Features

### Moderation
- **Kick** — Remove members from the server
- **Ban** — Ban members (with optional message deletion)
- **Mute / Unmute** — Role-based muting (configure Muted role via `/config`)
- **Add/Remove Role** — Quick role management

### Leveling System
- **XP Tracking** — Earn XP by chatting (configurable per server)
- **Levels** — Levels scale with XP (100 × level^1.5 per level)
- **Rank** — View your or others' rank and level
- **Leaderboard** — Paginated server-wide XP leaderboard
- **Level-up Notifications** — Friendly notifications when users level up

### Utilities
- **Server Info** — Display server details (members, channels, creation date)
- **User Info** — Display user details (join date, roles)
- **Reminders** — Set reminders (e.g. `30m`, `2h`, `1d`, max 7 days)

### Customization
- **Per-Server Config** — Log channel, muted role, level-up channel
- **XP Settings** — Enable/disable XP, XP per message, cooldown
- **Moderation Logging** — Log kicks, bans, mutes to a channel

## Setup

### 1. Prerequisites
- Node.js 18+
- A Discord Bot Token ([Discord Developer Portal](https://discord.com/developers/applications))

### 2. Install
```bash
cd discord-utilities-bot
npm install
```

### 3. Configure
Copy `.env.example` to `.env` and fill in:
```
DISCORD_TOKEN=your_bot_token
CLIENT_ID=your_application_id
```

### 4. Invite Bot
Use the OAuth2 URL generator in the Discord Developer Portal:
- Scopes: `bot`, `applications.commands`
- Bot Permissions: `Kick Members`, `Ban Members`, `Manage Roles`, `Moderate Members`, `View Channels`, `Send Messages`, `Manage Messages`, `Read Message History`

### 5. Run
```bash
npm run build
npm start
```

For development with hot reload:
```bash
npm run dev
```

## Quick Start (Server Admins)

1. **Set up muting** — Create a "Muted" role (deny Send Messages), then `/config muted_role @Muted`
2. **Enable logging** — `/config log_channel #mod-logs`
3. **Level-up channel** — `/config level_channel #level-ups` (optional; defaults to current channel)
4. **Adjust XP** — `/config xp true` and `/config xp_settings` for fine-tuning

## Data

All data is stored in `data/bot.db` (SQLite). Backup this folder for persistence.

## Running 24/7

To keep the bot online around the clock:

### Option 1: VPS / Cloud Server (recommended)
Host on a small VPS (DigitalOcean, Linode, Vultr, AWS Lightsail, etc. — often $5–6/month):
```bash
# Install Node.js, then:
cd discord-utilities-bot
npm install && npm run build
npx pm2 start dist/index.js --name discord-bot
npx pm2 save && npx pm2 startup  # Auto-restart on reboot
```

### Option 2: Free hosting (Railway, Render)
- **Railway** — Connect your GitHub repo, add env vars, and it will build and run automatically.
- **Render** — Free tier for web services; set the start command to `npm start`.

### Option 3: PM2 at home
If you run the bot on your own PC:
```bash
npm install -g pm2
npm run build
pm2 start dist/index.js --name discord-bot
pm2 startup  # Restart after reboots (optional)
```
Your PC must stay on for the bot to stay online.

## License

MIT
"# repo" 
