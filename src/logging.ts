import { Guild, User, Message, GuildMember } from 'discord.js';
import { createEmbed } from './embeds';
import { getDb } from './database';
import { getGuildConfig } from './config';

async function getLogChannel(guild: Guild) {
  const config = getGuildConfig(getDb(), guild.id);
  if (!config.logChannelId) return null;
  const channel = guild.channels.cache.get(config.logChannelId);
  return channel?.isTextBased() ? channel : null;
}

export async function logModAction(
  guild: Guild,
  action: string,
  details: {
    moderator: User;
    target: User;
    reason?: string;
    duration?: string;
  }
) {
  const channel = await getLogChannel(guild);
  if (!channel) return;

  const embed = createEmbed({
    title: `📌 ${action}`,
    color: 'warning',
    fields: [
      { name: 'Moderator', value: details.moderator.tag, inline: true },
      { name: 'Target', value: details.target.tag, inline: true },
      { name: 'Reason', value: details.reason || 'No reason provided', inline: false },
      ...(details.duration ? [{ name: 'Duration', value: details.duration, inline: true }] : []),
    ],
    timestamp: true,
  });

  await channel.send({ embeds: [embed] }).catch(() => {});
}

export async function logMessageDelete(
  guild: Guild,
  channelId: string,
  message: { author: User; content: string; id: string },
  deletedBy?: User
) {
  const channel = await getLogChannel(guild);
  if (!channel) return;

  const embed = createEmbed({
    title: '🗑️ Message Deleted',
    color: 'warning',
    description: `**Author:** ${message.author.tag}\n**Channel:** <#${channelId}>\n**Deleted by:** ${deletedBy?.tag ?? 'Unknown'}`,
    fields: message.content
      ? [{ name: 'Content', value: message.content.slice(0, 1024) + (message.content.length > 1024 ? '...' : ''), inline: false }]
      : [],
    footer: `Message ID: ${message.id}`,
    timestamp: true,
  });

  await channel.send({ embeds: [embed] }).catch(() => {});
}

export async function logMessageEdit(guild: Guild, oldMsg: { content: string; id: string }, newMsg: Message) {
  const channel = await getLogChannel(guild);
  if (!channel || oldMsg.content === newMsg.content) return;

  const embed = createEmbed({
    title: '✏️ Message Edited',
    color: 'warning',
    description: `**Author:** ${newMsg.author.tag}\n**Channel:** <#${newMsg.channel.id}>`,
    fields: [
      { name: 'Before', value: (oldMsg.content || '*empty*').slice(0, 1024) + (oldMsg.content.length > 1024 ? '...' : ''), inline: false },
      { name: 'After', value: (newMsg.content || '*empty*').slice(0, 1024) + (newMsg.content.length > 1024 ? '...' : ''), inline: false },
    ],
    footer: `Message ID: ${newMsg.id}`,
    timestamp: true,
  });

  await channel.send({ embeds: [embed] }).catch(() => {});
}

export async function logMemberJoin(guild: Guild, member: GuildMember) {
  const channel = await getLogChannel(guild);
  if (!channel) return;

  const embed = createEmbed({
    title: '📥 Member Joined',
    color: 'success',
    description: `${member.user.tag} (${member.user.id})`,
    fields: [
      { name: 'Account Created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
      { name: 'Member Count', value: guild.memberCount.toString(), inline: true },
    ],
    thumbnail: member.user.displayAvatarURL({ size: 128 }),
    timestamp: true,
  });

  await channel.send({ embeds: [embed] }).catch(() => {});
}

export async function logMemberLeave(guild: Guild, member: GuildMember | { user: User; id: string }) {
  const channel = await getLogChannel(guild);
  if (!channel) return;

  const user = member.user;
  const embed = createEmbed({
    title: '📤 Member Left',
    color: 'error',
    description: `${user.tag} (${user.id})`,
    fields: [
      { name: 'Joined', value: member instanceof GuildMember && member.joinedAt
        ? `<t:${Math.floor(member.joinedAt.getTime() / 1000)}:R>` : 'Unknown', inline: true },
      { name: 'Member Count', value: guild.memberCount.toString(), inline: true },
    ],
    thumbnail: user.displayAvatarURL({ size: 128 }),
    timestamp: true,
  });

  await channel.send({ embeds: [embed] }).catch(() => {});
}

export async function logCommand(guild: Guild, userId: string, userTag: string, command: string, args: string, channelId: string) {
  const channel = await getLogChannel(guild);
  if (!channel) return;

  const embed = createEmbed({
    title: '⌨️ Command Used',
    color: 'primary',
    fields: [
      { name: 'User', value: `${userTag} (${userId})`, inline: true },
      { name: 'Command', value: command, inline: true },
      { name: 'Channel', value: `<#${channelId}>`, inline: true },
      ...(args ? [{ name: 'Arguments', value: args.slice(0, 1024), inline: false }] : []),
    ],
    timestamp: true,
  });

  await channel.send({ embeds: [embed] }).catch(() => {});
}

export async function logError(guild: Guild | null, context: string, error: string | Error) {
  const errStr = typeof error === 'string' ? error : (error?.message || String(error));
  const channel = guild ? await getLogChannel(guild) : null;
  if (channel) {
    const embed = createEmbed({
      title: '❌ Error',
      color: 'error',
      fields: [
        { name: 'Context', value: context, inline: false },
        { name: 'Error', value: errStr.slice(0, 1024), inline: false },
      ],
      timestamp: true,
    });
    await channel.send({ embeds: [embed] }).catch(() => {});
  }
  console.error(`[${context}]`, errStr);
}
