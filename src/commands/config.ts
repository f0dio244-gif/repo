import { SlashCommandBuilder, ChannelType } from 'discord.js';
import { getDb } from '../database';
import { getGuildConfig, updateGuildConfig } from '../config';
import { createEmbed, successEmbed, errorEmbed } from '../embeds';

export const configCmd = new SlashCommandBuilder()
  .setName('config')
  .setDescription('Configure bot settings for this server')
  .setDefaultMemberPermissions(0x8) // Administrator
  .addSubcommand((s) =>
    s
      .setName('view')
      .setDescription('View current configuration')
  )
  .addSubcommand((s) =>
    s
      .setName('prefix')
      .setDescription('Set the command prefix for text commands')
      .addStringOption((o) =>
        o.setName('prefix').setDescription('New prefix (e.g. > or !)').setRequired(true).setMaxLength(5)
      )
  )
  .addSubcommand((s) =>
    s
      .setName('log_channel')
      .setDescription('Set the channel for moderation logs')
      .addChannelOption((o) =>
        o.setName('channel').setDescription('Channel for logs').addChannelTypes(ChannelType.GuildText).setRequired(true)
      )
  )
  .addSubcommand((s) =>
    s
      .setName('muted_role')
      .setDescription('Set the role used for muting')
      .addRoleOption((o) =>
        o.setName('role').setDescription('Muted role').setRequired(true)
      )
  )
  .addSubcommand((s) =>
    s
      .setName('level_channel')
      .setDescription('Set the channel for level-up notifications')
      .addChannelOption((o) =>
        o.setName('channel').setDescription('Channel (leave empty to use current)').addChannelTypes(ChannelType.GuildText)
      )
  )
  .addSubcommand((s) =>
    s
      .setName('xp')
      .setDescription('Enable or disable XP/leveling')
      .addBooleanOption((o) =>
        o.setName('enabled').setDescription('Enable XP system').setRequired(true)
      )
  )
  .addSubcommand((s) =>
    s
      .setName('xp_settings')
      .setDescription('Adjust XP gain settings')
      .addIntegerOption((o) =>
        o.setName('per_message').setDescription('XP per message (1-50)').setMinValue(1).setMaxValue(50)
      )
      .addIntegerOption((o) =>
        o.setName('cooldown').setDescription('Cooldown in seconds between XP gains').setMinValue(10).setMaxValue(300)
      )
  )
  .toJSON();

export function handleConfigView(guildId: string) {
  const config = getGuildConfig(getDb(), guildId);
  return createEmbed({
    title: '⚙️ Server Configuration',
    fields: [
      { name: 'Prefix', value: config.prefix || '>', inline: true },
      { name: 'Log Channel', value: config.logChannelId ? `<#${config.logChannelId}>` : 'Not set', inline: true },
      { name: 'Muted Role', value: config.mutedRoleId ? `<@&${config.mutedRoleId}>` : 'Not set', inline: true },
      { name: 'Level Channel', value: config.levelChannelId ? `<#${config.levelChannelId}>` : 'DMs / current', inline: true },
      { name: 'XP Enabled', value: config.xpEnabled ? 'Yes' : 'No', inline: true },
      { name: 'XP per Message', value: config.xpPerMessage.toString(), inline: true },
      { name: 'XP Cooldown', value: `${config.xpCooldownMs / 1000}s`, inline: true },
    ],
  });
}
