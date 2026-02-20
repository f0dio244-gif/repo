import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  GuildMember,
  EmbedBuilder,
} from 'discord.js';
import { createEmbed, successEmbed, errorEmbed } from '../embeds';

export const kickCmd = new SlashCommandBuilder()
  .setName('kick')
  .setDescription('Kick a member from the server')
  .addUserOption((o) =>
    o.setName('user').setDescription('User to kick').setRequired(true)
  )
  .addStringOption((o) =>
    o.setName('reason').setDescription('Reason for the kick')
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
  .toJSON();

export const banCmd = new SlashCommandBuilder()
  .setName('ban')
  .setDescription('Ban a member from the server')
  .addUserOption((o) =>
    o.setName('user').setDescription('User to ban').setRequired(true)
  )
  .addIntegerOption((o) =>
    o.setName('delete_days').setDescription('Delete messages from the last N days (0-7)').setMinValue(0).setMaxValue(7)
  )
  .addStringOption((o) =>
    o.setName('reason').setDescription('Reason for the ban')
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
  .toJSON();

export const muteCmd = new SlashCommandBuilder()
  .setName('mute')
  .setDescription('Mute a member (requires a Muted role)')
  .addUserOption((o) =>
    o.setName('user').setDescription('User to mute').setRequired(true)
  )
  .addIntegerOption((o) =>
    o.setName('duration').setDescription('Duration in minutes (0 = until unmuted)').setMinValue(0)
  )
  .addStringOption((o) =>
    o.setName('reason').setDescription('Reason for the mute')
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
  .toJSON();

export const unmuteCmd = new SlashCommandBuilder()
  .setName('unmute')
  .setDescription('Unmute a muted member')
  .addUserOption((o) =>
    o.setName('user').setDescription('User to unmute').setRequired(true)
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
  .toJSON();

export const addRoleCmd = new SlashCommandBuilder()
  .setName('addrole')
  .setDescription('Add a role to a member')
  .addUserOption((o) =>
    o.setName('user').setDescription('Member to add role to').setRequired(true)
  )
  .addRoleOption((o) =>
    o.setName('role').setDescription('Role to add').setRequired(true)
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
  .toJSON();

export const removeRoleCmd = new SlashCommandBuilder()
  .setName('removerole')
  .setDescription('Remove a role from a member')
  .addUserOption((o) =>
    o.setName('user').setDescription('Member to remove role from').setRequired(true)
  )
  .addRoleOption((o) =>
    o.setName('role').setDescription('Role to remove').setRequired(true)
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
  .toJSON();

export async function handleKick(
  target: GuildMember,
  moderator: GuildMember,
  reason: string | null
) {
  if (!target.kickable) {
    return { success: false, message: 'I cannot kick this user. They may have a higher role.' };
  }
  if (target.roles.highest.position >= moderator.roles.highest.position && moderator.id !== target.guild.ownerId) {
    return { success: false, message: 'You cannot kick someone with an equal or higher role.' };
  }

  const r = reason || 'No reason provided';
  await target.send({
    embeds: [
      createEmbed({
        title: 'You have been kicked',
        description: `You were kicked from **${target.guild.name}**.\n**Reason:** ${r}`,
        color: 'warning',
      }),
    ],
  }).catch(() => {});

  await target.kick(r);
  return { success: true, message: `Successfully kicked **${target.user.tag}**.` };
}

export async function handleBan(
  target: GuildMember | { id: string; tag: string },
  moderator: GuildMember,
  reason: string | null,
  deleteDays: number
) {
  const guild = moderator.guild;
  const member = target instanceof GuildMember ? target : null;

  if (member) {
    if (!member.bannable) {
      return { success: false, message: 'I cannot ban this user. They may have a higher role.' };
    }
    if (member.roles.highest.position >= moderator.roles.highest.position && moderator.id !== guild.ownerId) {
      return { success: false, message: 'You cannot ban someone with an equal or higher role.' };
    }
  }

  const r = reason || 'No reason provided';
  await guild.members.ban(target instanceof GuildMember ? target : target.id, {
    deleteMessageSeconds: deleteDays ? deleteDays * 86400 : undefined,
    reason: r,
  });

  return { success: true, message: `Successfully banned **${target instanceof GuildMember ? target.user.tag : target.tag}**.` };
}

export async function handleMute(
  target: GuildMember,
  moderator: GuildMember,
  mutedRoleId: string | null,
  durationMinutes: number | null,
  reason: string | null,
  saveMuteRecord?: (guildId: string, userId: string, expiresAt: number, reason: string | null, modId: string) => void
) {
  if (!mutedRoleId) {
    return { success: false, message: 'Muted role is not configured. Use `/config muted_role` to set it.' };
  }

  const role = target.guild.roles.cache.get(mutedRoleId);
  if (!role) {
    return { success: false, message: 'The configured Muted role no longer exists.' };
  }

  if (target.roles.cache.has(mutedRoleId)) {
    return { success: false, message: 'This user is already muted.' };
  }

  if (role.position >= target.guild.members.me!.roles.highest.position) {
    return { success: false, message: 'The Muted role is higher than my highest role. I cannot assign it.' };
  }

  if (target.roles.highest.position >= moderator.roles.highest.position && moderator.id !== target.guild.ownerId) {
    return { success: false, message: 'You cannot mute someone with an equal or higher role.' };
  }

  await target.roles.add(role);

  const now = Math.floor(Date.now() / 1000);
  const expiresAt = durationMinutes && durationMinutes > 0
    ? now + durationMinutes * 60
    : 2147483647; // Far future for permanent mutes
  if (saveMuteRecord) {
    saveMuteRecord(target.guild.id, target.id, expiresAt, reason, moderator.id);
  }

  const duration = durationMinutes && durationMinutes > 0 ? ` for ${durationMinutes} minute(s)` : '';
  return { success: true, message: `Successfully muted **${target.user.tag}**${duration}.` };
}

export async function handleUnmute(
  target: GuildMember,
  mutedRoleId: string | null
) {
  if (!mutedRoleId) {
    return { success: false, message: 'Muted role is not configured.' };
  }
  if (!target.roles.cache.has(mutedRoleId)) {
    return { success: false, message: 'This user is not muted.' };
  }

  await target.roles.remove(mutedRoleId);
  return { success: true, message: `Successfully unmuted **${target.user.tag}**.` };
}
