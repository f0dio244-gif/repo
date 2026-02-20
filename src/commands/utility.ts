import {
  SlashCommandBuilder,
  time,
  TimestampStyles,
} from 'discord.js';
import { createEmbed } from '../embeds';

export const serverinfoCmd = new SlashCommandBuilder()
  .setName('serverinfo')
  .setDescription('View information about this server')
  .toJSON();

export const userinfoCmd = new SlashCommandBuilder()
  .setName('userinfo')
  .setDescription('View information about a user')
  .addUserOption((o) =>
    o.setName('user').setDescription('User to look up (default: you)')
  )
  .toJSON();

export const reminderCmd = new SlashCommandBuilder()
  .setName('remind')
  .setDescription('Set a reminder')
  .addStringOption((o) =>
    o.setName('time').setDescription('When to remind (e.g. 30m, 2h, 1d)').setRequired(true)
  )
  .addStringOption((o) =>
    o.setName('message').setDescription('What to remind you about').setRequired(true)
  )
  .toJSON();

const TIME_REGEX = /^(\d+)(m|h|d|s)$/i;

function parseReminderTime(input: string): number | null {
  const m = input.match(TIME_REGEX);
  if (!m) return null;
  const val = parseInt(m[1], 10);
  const unit = m[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
  };
  const sec = val * (multipliers[unit] ?? 0);
  if (sec <= 0 || sec > 604800) return null; // Max 7 days
  return Math.floor(Date.now() / 1000) + sec;
}

export function handleServerInfo(guild: import('discord.js').Guild) {
  const owner = guild.members.cache.get(guild.ownerId);
  const channels = guild.channels.cache;
  const text = channels.filter((c) => c.isTextBased() && !c.isThread()).size;
  const voice = channels.filter((c) => c.isVoiceBased()).size;

  return createEmbed({
    title: `📋 ${guild.name}`,
    description: guild.description ?? undefined,
    thumbnail: guild.iconURL({ size: 256 }) ?? undefined,
    fields: [
      { name: 'Owner', value: owner?.user.tag ?? 'Unknown', inline: true },
      { name: 'Members', value: guild.memberCount.toString(), inline: true },
      { name: 'ID', value: guild.id, inline: true },
      { name: 'Created', value: time(guild.createdAt, TimestampStyles.RelativeTime), inline: true },
      { name: 'Channels', value: `${text} text • ${voice} voice`, inline: true },
      { name: 'Roles', value: guild.roles.cache.size.toString(), inline: true },
    ],
  });
}

export function handleUserInfo(member: import('discord.js').GuildMember) {
  const user = member.user;
  const roles = member.roles.cache
    .filter((r) => r.id !== member.guild.id)
    .sort((a, b) => b.position - a.position)
    .map((r) => r.toString())
    .slice(0, 10);
  const roleList = roles.length > 0 ? roles.join(', ') + (member.roles.cache.size > 11 ? '...' : '') : 'None';

  return createEmbed({
    title: `👤 ${user.tag}`,
    thumbnail: user.displayAvatarURL({ size: 256 }),
    fields: [
      { name: 'ID', value: user.id, inline: true },
      { name: 'Joined', value: member.joinedAt ? time(member.joinedAt, TimestampStyles.RelativeTime) : 'Unknown', inline: true },
      { name: 'Created', value: time(user.createdAt, TimestampStyles.RelativeTime), inline: true },
      { name: 'Roles', value: roleList, inline: false },
    ],
  });
}

export function parseAndScheduleReminder(
  db: import('../database').DbLike,
  timeStr: string,
  content: string,
  guildId: string,
  userId: string,
  channelId: string
): { success: boolean; message: string; remindAt?: number } {
  const remindAt = parseReminderTime(timeStr);
  if (!remindAt) {
    return {
      success: false,
      message: 'Invalid time format. Use: `30m`, `2h`, `1d` (max 7 days).',
    };
  }

  db.prepare(`
    INSERT INTO reminders (guild_id, user_id, channel_id, content, remind_at) VALUES (?, ?, ?, ?, ?)
  `).run(guildId, userId, channelId, content, remindAt);

  return {
    success: true,
    message: `Reminder set for ${time(remindAt, TimestampStyles.RelativeTime)}.`,
    remindAt,
  };
}
