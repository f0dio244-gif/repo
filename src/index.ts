import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  Events,
  ChatInputCommandInteraction,
  Message,
  Collection,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { initDatabase, getDb } from './database';
import { getGuildConfig } from './config';
import { addXp } from './leveling';
import { levelUpEmbed } from './embeds';
import { logModAction, logMessageDelete, logMessageEdit, logMemberJoin, logMemberLeave, logCommand, logError } from './logging';

// Ensure data directory exists
const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.DirectMessages,
  ],
});

const commandHandlers = new Collection<string, (i: ChatInputCommandInteraction) => Promise<unknown>>();

const mod = require('./commands/moderation');
const lev = require('./commands/leveling');
const util = require('./commands/utility');
const cfg = require('./commands/config');
const help = require('./commands/help');
const econ = require('./commands/economy');
const games = require('./commands/minigames');
const fun = require('./commands/fun');

const commands: Record<string, unknown>[] = [
  mod.kickCmd, mod.banCmd, mod.muteCmd, mod.unmuteCmd, mod.addRoleCmd, mod.removeRoleCmd,
  lev.rankCmd, lev.leaderboardCmd,
  util.serverinfoCmd, util.userinfoCmd, util.reminderCmd,
  cfg.configCmd, help.helpCmd,
  econ.balanceCmd, econ.payCmd, econ.robCmd, econ.workCmd, econ.shopCmd, econ.inventoryCmd, econ.buyCmd, econ.coinleaderboardCmd,
  games.slotsCmd, games.dailyCmd, games.fishCmd, games.triviaCmd, games.puzzleCmd, games.rpsCmd, games.dabCmd, games.fortuneCmd,
  fun.jokeCmd, fun.memeCmd, fun.eightballCmd, fun.factCmd, fun.complimentCmd, fun.insultCmd,
];

// Deploy slash commands
async function deployCommands() {
  const token = process.env.DISCORD_TOKEN;
  const clientId = process.env.CLIENT_ID;
  if (!token || !clientId) {
    console.error('Missing DISCORD_TOKEN or CLIENT_ID in .env');
    process.exit(1);
  }

  const rest = new REST({ version: '10' }).setToken(token);
  await rest.put(Routes.applicationCommands(clientId), {
    body: commands.map((c) => ({ ...c, name: (c as { name: string }).name })),
  });
  console.log('Slash commands deployed.');
}

// Interaction handler
client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isChatInputCommand()) {
    const { commandName } = interaction;
    const handler = commandHandlers.get(commandName);
    if (!handler) return;
    try {
      if (interaction.guild) {
        const args = interaction.options.data.map(o => `${o.name}:${o.value}`).join(' ');
        await logCommand(interaction.guild, interaction.user.id, interaction.user.tag, commandName, args, interaction.channelId);
      }
      await handler(interaction);
    } catch (err) {
      if (interaction.guild) await logError(interaction.guild, `Slash command: ${commandName}`, err as Error);
      const msg = { content: 'An unexpected error occurred. Please try again later.', ephemeral: true };
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(msg).catch(() => {});
      } else {
        await interaction.reply(msg).catch(() => {});
      }
    }
    return;
  }

  if (interaction.isButton()) {
    const parts = (interaction.customId || '').split(':');
    const type = parts[0], id = parts[1], idx = parts[2];
    if (type === 'trivia' && id) {
      const { checkTriviaAnswer } = require('./commands/minigames');
      const data = require('./pending').getTrivia(id);
      if (!data || data.userId !== interaction.user.id) {
        return interaction.reply({ content: 'This trivia has expired or is not yours.', ephemeral: true }).catch(() => {});
      }
      const optIdx = idx !== undefined ? parseInt(idx, 10) : -1;
      const answer = (optIdx >= 0 && data.options[optIdx]) ? data.options[optIdx] : '';
      const { correct, reward } = checkTriviaAnswer(data.guildId, data.userId, answer, data.answer);
      const embed = require('./embeds').createEmbed({
        title: '📚 Trivia',
        description: correct ? `Correct! +**${reward}** coins!` : `Wrong! The answer was **${data.answer}**.`,
        color: correct ? 'success' : 'error',
      });
      return interaction.update({ embeds: [embed], components: [] }).catch(() => {});
    }
    if (type === 'puzzle' && id) {
      const modal = new ModalBuilder().setCustomId(`puzzle_modal:${id}`).setTitle('Puzzle Answer');
      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(
          new TextInputBuilder().setCustomId('answer').setLabel('Unscramble the word').setStyle(TextInputStyle.Short).setRequired(true)
        )
      );
      return interaction.showModal(modal).catch(() => {});
    }
  }

  if (interaction.isModalSubmit()) {
    const [type, id] = (interaction.customId || '').split(':');
    if (type === 'puzzle_modal' && id) {
      const { getPuzzle } = require('./pending');
      const { checkPuzzleAnswer } = require('./commands/minigames');
      const data = getPuzzle(id);
      if (!data || data.userId !== interaction.user.id) {
        return interaction.reply({ content: 'This puzzle has expired.', ephemeral: true }).catch(() => {});
      }
      const answer = interaction.fields.getTextInputValue('answer') || '';
      const { correct, reward } = checkPuzzleAnswer(data.guildId, data.userId, answer, data.word);
      const embed = require('./embeds').createEmbed({
        title: '🧩 Puzzle',
        description: correct ? `Correct! The word was **${data.word}**. +**${reward}** coins!` : `Wrong! The word was **${data.word}**.`,
        color: correct ? 'success' : 'error',
      });
      return interaction.reply({ embeds: [embed], ephemeral: true }).catch(() => {});
    }
  }
});

// Register handlers
import {
  handleKick,
  handleBan,
  handleMute,
  handleUnmute,
} from './commands/moderation';
import { handleRank, handleLeaderboard } from './commands/leveling';
import {
  handleServerInfo,
  handleUserInfo,
  parseAndScheduleReminder,
} from './commands/utility';
import { handleConfigView } from './commands/config';
import { handleHelp } from './commands/help';
import { updateGuildConfig } from './config';
import { createEmbed, successEmbed, errorEmbed } from './embeds';

commandHandlers.set('kick', async (i) => {
  const target = i.options.getMember('user') as import('discord.js').GuildMember;
  const reason = i.options.getString('reason');
  if (!target) {
    return i.reply({ embeds: [errorEmbed('Error', 'User not found.')], ephemeral: true });
  }
  const result = await handleKick(target, i.member as import('discord.js').GuildMember, reason);
  if (!result.success) {
    return i.reply({ embeds: [errorEmbed('Kick Failed', result.message)], ephemeral: true });
  }
  await logModAction(i.guild!, 'Member Kicked', {
    moderator: i.user,
    target: target.user,
    reason: reason ?? undefined,
  });
  await i.reply({ embeds: [successEmbed('Kicked', result.message)] });
});

commandHandlers.set('ban', async (i) => {
  const user = i.options.getUser('user', true);
  const deleteDays = i.options.getInteger('delete_days') ?? 0;
  const reason = i.options.getString('reason');
  const target = await i.guild!.members.fetch(user).catch(() => null);
  const result = await handleBan(
    target ?? { id: user.id, tag: user.tag },
    i.member as import('discord.js').GuildMember,
    reason,
    deleteDays
  );
  if (!result.success) {
    return i.reply({ embeds: [errorEmbed('Ban Failed', result.message)], ephemeral: true });
  }
  await logModAction(i.guild!, 'Member Banned', {
    moderator: i.user,
    target: user,
    reason: reason ?? undefined,
  });
  await i.reply({ embeds: [successEmbed('Banned', result.message)] });
});

commandHandlers.set('mute', async (i) => {
  const target = i.options.getMember('user') as import('discord.js').GuildMember;
  const duration = i.options.getInteger('duration');
  const reason = i.options.getString('reason');
  if (!target) {
    return i.reply({ embeds: [errorEmbed('Error', 'User not found.')], ephemeral: true });
  }
  const config = getGuildConfig(getDb(), i.guild!.id);
  const saveMute = (gid: string, uid: string, exp: number, r: string | null, modId: string) => {
    getDb().prepare(`
      INSERT INTO mutes (guild_id, user_id, expires_at, reason, mod_id) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(guild_id, user_id) DO UPDATE SET expires_at = excluded.expires_at, reason = excluded.reason, mod_id = excluded.mod_id
    `).run(gid, uid, exp, r, modId);
  };
  const result = await handleMute(
    target,
    i.member as import('discord.js').GuildMember,
    config.mutedRoleId,
    duration,
    reason,
    saveMute
  );
  if (!result.success) {
    return i.reply({ embeds: [errorEmbed('Mute Failed', result.message)], ephemeral: true });
  }
  await logModAction(i.guild!, 'Member Muted', {
    moderator: i.user,
    target: target.user,
    reason: reason ?? undefined,
    duration: duration ? `${duration}m` : undefined,
  });
  await i.reply({ embeds: [successEmbed('Muted', result.message)] });
});

commandHandlers.set('unmute', async (i) => {
  const target = i.options.getMember('user') as import('discord.js').GuildMember;
  if (!target) {
    return i.reply({ embeds: [errorEmbed('Error', 'User not found.')], ephemeral: true });
  }
  const config = getGuildConfig(getDb(), i.guild!.id);
  const result = await handleUnmute(target, config.mutedRoleId);
  if (!result.success) {
    return i.reply({ embeds: [errorEmbed('Unmute Failed', result.message)], ephemeral: true });
  }
  getDb().prepare('DELETE FROM mutes WHERE guild_id = ? AND user_id = ?').run(i.guild!.id, target.id);
  await i.reply({ embeds: [successEmbed('Unmuted', result.message)] });
});

commandHandlers.set('addrole', async (i) => {
  const target = i.options.getMember('user') as import('discord.js').GuildMember;
  const role = i.options.getRole('role', true);
  if (!target) {
    return i.reply({ embeds: [errorEmbed('Error', 'User not found.')], ephemeral: true });
  }
  try {
    await target.roles.add(role.id);
    await i.reply({ embeds: [successEmbed('Role Added', `Added **${role.name}** to **${target.user.tag}**.`)] });
  } catch {
    await i.reply({ embeds: [errorEmbed('Error', 'Could not add role. Check role hierarchy.')], ephemeral: true });
  }
});

commandHandlers.set('removerole', async (i) => {
  const target = i.options.getMember('user') as import('discord.js').GuildMember;
  const role = i.options.getRole('role', true);
  if (!target) {
    return i.reply({ embeds: [errorEmbed('Error', 'User not found.')], ephemeral: true });
  }
  try {
    await target.roles.remove(role.id);
    await i.reply({ embeds: [successEmbed('Role Removed', `Removed **${role.name}** from **${target.user.tag}**.`)] });
  } catch {
    await i.reply({ embeds: [errorEmbed('Error', 'Could not remove role.')], ephemeral: true });
  }
});

commandHandlers.set('rank', async (i) => {
  const user = i.options.getUser('user') ?? i.user;
  const member = await i.guild!.members.fetch(user).catch(() => null);
  const embed = handleRank(
    user.id,
    user.tag,
    user.displayAvatarURL({ size: 128 }),
    i.guild!.id
  );
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('leaderboard', async (i) => {
  await i.deferReply();
  const page = i.options.getInteger('page') ?? 1;
  const embed = await handleLeaderboard(client, i.guild!.id, i.guild!.name, page);
  await i.editReply({ embeds: [embed] });
});

commandHandlers.set('serverinfo', async (i) => {
  const embed = handleServerInfo(i.guild!);
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('userinfo', async (i) => {
  const user = i.options.getUser('user') ?? i.user;
  const member = await i.guild!.members.fetch(user).catch(() => null);
  if (!member) {
    return i.reply({ embeds: [errorEmbed('Error', 'User not found.')], ephemeral: true });
  }
  const embed = handleUserInfo(member);
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('remind', async (i) => {
  const timeStr = i.options.getString('time', true);
  const content = i.options.getString('message', true);
  const result = parseAndScheduleReminder(
    getDb(),
    timeStr,
    content,
    i.guild!.id,
    i.user.id,
    i.channel!.id
  );
  if (!result.success) {
    return i.reply({ embeds: [errorEmbed('Invalid Time', result.message)], ephemeral: true });
  }
  await i.reply({ embeds: [successEmbed('Reminder Set', result.message!)] });
});

commandHandlers.set('config', async (i) => {
  const sub = i.options.getSubcommand();
  if (sub === 'view') {
    const embed = handleConfigView(i.guild!.id);
    return i.reply({ embeds: [embed], ephemeral: true });
  }

  if (sub === 'prefix') {
    const prefix = i.options.getString('prefix', true).trim().slice(0, 5) || '>';
    updateGuildConfig(getDb(), i.guild!.id, { prefix });
    return i.reply({ embeds: [successEmbed('Updated', `Prefix set to \`${prefix}\`.`)], ephemeral: true });
  }

  if (sub === 'log_channel') {
    const ch = i.options.getChannel('channel', true);
    updateGuildConfig(getDb(), i.guild!.id, { logChannelId: ch.id });
    return i.reply({ embeds: [successEmbed('Updated', `Log channel set to <#${ch.id}>.`)], ephemeral: true });
  }

  if (sub === 'muted_role') {
    const role = i.options.getRole('role', true);
    updateGuildConfig(getDb(), i.guild!.id, { mutedRoleId: role.id });
    return i.reply({ embeds: [successEmbed('Updated', `Muted role set to **${role.name}**.`)], ephemeral: true });
  }

  if (sub === 'level_channel') {
    const ch = i.options.getChannel('channel');
    updateGuildConfig(getDb(), i.guild!.id, { levelChannelId: ch?.id ?? null });
    return i.reply({
      embeds: [successEmbed('Updated', ch ? `Level-up channel set to <#${ch.id}>.` : 'Level-up channel cleared.')],
      ephemeral: true,
    });
  }

  if (sub === 'xp') {
    const enabled = i.options.getBoolean('enabled', true);
    updateGuildConfig(getDb(), i.guild!.id, { xpEnabled: enabled });
    return i.reply({
      embeds: [successEmbed('Updated', `XP system ${enabled ? 'enabled' : 'disabled'}.`)],
      ephemeral: true,
    });
  }

  if (sub === 'xp_settings') {
    const perMsg = i.options.getInteger('per_message');
    const cooldown = i.options.getInteger('cooldown');
    const updates: { xpPerMessage?: number; xpCooldownMs?: number } = {};
    if (perMsg != null) updates.xpPerMessage = perMsg;
    if (cooldown != null) updates.xpCooldownMs = cooldown * 1000;
    if (Object.keys(updates).length > 0) {
      updateGuildConfig(getDb(), i.guild!.id, updates);
    }
    return i.reply({
      embeds: [successEmbed('Updated', 'XP settings updated.')],
      ephemeral: true,
    });
  }
});

commandHandlers.set('help', async (i) => {
  const prefix = getGuildConfig(getDb(), i.guild!.id).prefix || '>';
  const embed = handleHelp(prefix);
  await i.reply({ embeds: [embed], ephemeral: true });
});

// Economy
import * as econHandlers from './commands/economy';
import * as gameHandlers from './commands/minigames';
import * as funHandlers from './commands/fun';
import { setTrivia, setPuzzle, genId } from './pending';

commandHandlers.set('balance', async (i) => {
  const target = i.options.getUser('user') ?? i.user;
  const embed = econHandlers.handleBalance(i.guild!.id, i.user.id, i.user.tag, target.id, target.tag);
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('pay', async (i) => {
  const target = i.options.getUser('user', true);
  const amount = i.options.getInteger('amount', true);
  const result = econHandlers.handlePay(i.guild!.id, i.user.id, target.id, amount, i.user.tag, target.tag);
  if (!result.success) return i.reply({ embeds: [errorEmbed('Error', result.message!)], ephemeral: true });
  await i.reply({ embeds: [successEmbed('Payment Sent', result.message!)] });
});

commandHandlers.set('rob', async (i) => {
  const target = i.options.getUser('user', true);
  const result = econHandlers.handleRob(i.guild!.id, i.user.id, target.id, i.user.tag, target.tag);
  const color = result.success ? 'success' : 'error';
  const embed = createEmbed({ title: result.success ? '💰 Robbed!' : '🚨 Caught!', description: result.message!, color });
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('work', async (i) => {
  const result = econHandlers.handleWork(i.guild!.id, i.user.id, i.user.tag);
  if (!result.success) return i.reply({ embeds: [errorEmbed('Too Tired', result.message!)], ephemeral: true });
  await i.reply({ embeds: [successEmbed('Work Complete', result.message!)] });
});

commandHandlers.set('shop', async (i) => {
  const embed = econHandlers.handleShop();
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('inventory', async (i) => {
  const target = i.options.getUser('user') ?? i.user;
  const embed = econHandlers.handleInventory(i.guild!.id, i.user.id, i.user.tag, target.id, target.tag);
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('buy', async (i) => {
  const itemId = i.options.getString('item', true);
  const result = econHandlers.handleBuy(i.guild!.id, i.user.id, itemId);
  if (!result.success) return i.reply({ embeds: [errorEmbed('Purchase Failed', result.message!)], ephemeral: true });
  await i.reply({ embeds: [successEmbed('Purchase Complete', result.message!)] });
});

commandHandlers.set('cointop', async (i) => {
  await i.deferReply();
  const page = i.options.getInteger('page') ?? 1;
  const embed = await econHandlers.handleCoinLeaderboard(client, i.guild!.id, i.guild!.name, page);
  await i.editReply({ embeds: [embed] });
});

// Minigames
commandHandlers.set('slots', async (i) => {
  const result = gameHandlers.handleSlots(i.guild!.id, i.user.id, i.user.tag);
  if (typeof result === 'object' && 'success' in result && !result.success) {
    return i.reply({ embeds: [errorEmbed('Slots', result.message!)], ephemeral: true });
  }
  await i.reply({ embeds: [result as import('discord.js').EmbedBuilder] });
});

commandHandlers.set('daily', async (i) => {
  const result = gameHandlers.handleDaily(i.guild!.id, i.user.id, i.user.tag);
  if (typeof result === 'object' && 'success' in result && !result.success) {
    return i.reply({ embeds: [errorEmbed('Daily', result.message!)], ephemeral: true });
  }
  await i.reply({ embeds: [result as import('discord.js').EmbedBuilder] });
});

commandHandlers.set('fish', async (i) => {
  const result = gameHandlers.handleFish(i.guild!.id, i.user.id, i.user.tag);
  if (typeof result === 'object' && 'success' in result && !result.success) {
    return i.reply({ embeds: [errorEmbed('Fishing', result.message!)], ephemeral: true });
  }
  await i.reply({ embeds: [result as import('discord.js').EmbedBuilder] });
});

commandHandlers.set('trivia', async (i) => {
  const data = gameHandlers.handleTrivia(i.guild!.id, i.user.id);
  const id = genId();
  setTrivia(id, data.guildId, data.userId, data.answer, data.options);
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    data.options.slice(0, 4).map((opt: string, idx: number) =>
      new ButtonBuilder().setCustomId(`trivia:${id}:${idx}`).setLabel(opt.slice(0, 80)).setStyle(ButtonStyle.Primary)
    )
  );
  const embed = createEmbed({ title: '📚 Trivia', description: data.question, color: 'primary', footer: 'Pick an answer below.' });
  await i.reply({ embeds: [embed], components: [row] });
});

commandHandlers.set('puzzle', async (i) => {
  const data = gameHandlers.handlePuzzle(i.guild!.id, i.user.id);
  const id = genId();
  setPuzzle(id, data.guildId, data.userId, data.word);
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`puzzle:${id}`).setLabel('Submit Answer').setStyle(ButtonStyle.Primary)
  );
  const embed = createEmbed({ title: '🧩 Puzzle', description: `Unscramble: **${data.scrambled}**`, color: 'primary', footer: 'Click the button to submit your answer.' });
  await i.reply({ embeds: [embed], components: [row] });
});

commandHandlers.set('rps', async (i) => {
  const choice = i.options.getString('choice', true);
  const embed = gameHandlers.handleRps(i.guild!.id, i.user.id, choice);
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('dab', async (i) => {
  const embed = gameHandlers.handleDab(i.guild!.id, i.user.id);
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('fortune', async (i) => {
  const embed = gameHandlers.handleFortune(i.guild!.id, i.user.id);
  await i.reply({ embeds: [embed] });
});

// Fun
commandHandlers.set('joke', async (i) => {
  const embed = funHandlers.handleJoke();
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('meme', async (i) => {
  const embed = funHandlers.handleMeme();
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('8ball', async (i) => {
  const question = i.options.getString('question', true);
  const embed = funHandlers.handle8ball(question);
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('fact', async (i) => {
  const embed = funHandlers.handleFact();
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('compliment', async (i) => {
  const target = i.options.getUser('user', true);
  const embed = funHandlers.handleCompliment(target.tag, i.user.tag);
  await i.reply({ embeds: [embed] });
});

commandHandlers.set('insult', async (i) => {
  const target = i.options.getUser('user', true);
  const embed = funHandlers.handleInsult(target.tag, i.user.tag);
  await i.reply({ embeds: [embed] });
});

// Message handler: Prefix commands + XP
client.on(Events.MessageCreate, async (message: Message) => {
  if (message.author.bot) return;
  if (!message.guild) return;

  const config = getGuildConfig(getDb(), message.guild.id);
  const prefix = config.prefix || '>';

  // Prefix commands
  const { handlePrefixCommand } = await import('./prefixHandler');
  try {
    const wasCommand = await handlePrefixCommand(message, prefix, client);
    if (wasCommand) {
      const match = message.content.slice(prefix.length).trim().match(/^(\S+)(?:\s+(.*))?/s);
      const cmd = match?.[1] ?? '';
      const args = match?.[2] ?? '';
      await logCommand(message.guild, message.author.id, message.author.tag, cmd, args, message.channel.id);
      return;
    }
  } catch (err) {
    await logError(message.guild, 'Prefix command', err as Error);
  }

  // XP (skip if it was a command)
  if (!config.xpEnabled) return;

  const { newXp, leveledUp, newLevel } = addXp(getDb(), message.guild.id, message.author.id, config.xpPerMessage);

  if (leveledUp) {
    const channelId = config.levelChannelId ?? message.channel.id;
    const channel = message.guild.channels.cache.get(channelId);
    if (channel?.isTextBased()) {
      const embed = levelUpEmbed(
        message.author.tag,
        newLevel,
        message.author.displayAvatarURL({ size: 128 })
      );
      await channel.send({ content: message.author.toString(), embeds: [embed] }).catch(() => {});
    }
  }
});

// Message delete + edit logging
client.on(Events.MessageDelete, async (message) => {
  if (!message.guild || !message.author) return;
  const partial = message.partial ? await message.fetch().catch(() => null) : message;
  if (!partial) return;
  await logMessageDelete(message.guild, message.channelId, {
    author: partial.author,
    content: partial.content,
    id: partial.id,
  });
});

client.on(Events.MessageUpdate, async (oldMsg, newMsg) => {
  if (!newMsg.guild || newMsg.author?.bot) return;
  const fullNew = newMsg.partial ? await newMsg.fetch().catch(() => null) : newMsg;
  if (!fullNew || typeof fullNew.content !== 'string') return;
  let oldContent = '';
  if (oldMsg.partial) {
    const fetched = await oldMsg.fetch().catch(() => null);
    oldContent = fetched?.content ?? '';
  } else {
    oldContent = (oldMsg as Message).content ?? '';
  }
  if (oldContent === fullNew.content) return;
  await logMessageEdit(newMsg.guild, { content: oldContent, id: fullNew.id }, fullNew as Message);
});

client.on(Events.GuildMemberAdd, async (member) => {
  await logMemberJoin(member.guild, member);
});

client.on(Events.GuildMemberRemove, async (member) => {
  await logMemberLeave(member.guild, member);
});

// Reminder loop
async function processReminders() {
  const now = Math.floor(Date.now() / 1000);
  const rows = getDb().prepare('SELECT * FROM reminders WHERE remind_at <= ?').all(now) as {
    id: number;
    guild_id: string;
    user_id: string;
    channel_id: string;
    content: string;
  }[];

  for (const row of rows) {
    try {
      const channel = await client.channels.fetch(row.channel_id).catch(() => null);
      if (channel && 'send' in channel && typeof (channel as { send?: unknown }).send === 'function') {
        const user = await client.users.fetch(row.user_id).catch(() => null);
        await (channel as { send: (opts: unknown) => Promise<unknown> }).send({
          content: user ? `${user.toString()} Reminder:` : 'Reminder:',
          embeds: [{
            color: 0x5865f2,
            description: row.content,
            footer: { text: 'Scheduled reminder' },
            timestamp: new Date().toISOString(),
          }],
        });
      }
    } catch {}
    getDb().prepare('DELETE FROM reminders WHERE id = ?').run(row.id);
  }
}

setInterval(processReminders, 15000);

// Mute expiry — remove muted role when timer expires
async function processMuteExpiry() {
  const now = Math.floor(Date.now() / 1000);
  const rows = getDb().prepare('SELECT guild_id, user_id FROM mutes WHERE expires_at <= ?').all(now) as { guild_id: string; user_id: string }[];
  for (const row of rows) {
    try {
      const guild = await client.guilds.fetch(row.guild_id).catch(() => null);
      if (!guild) {
        getDb().prepare('DELETE FROM mutes WHERE guild_id = ? AND user_id = ?').run(row.guild_id, row.user_id);
        continue;
      }
      const config = getGuildConfig(getDb(), row.guild_id);
      if (config.mutedRoleId) {
        const member = await guild.members.fetch(row.user_id).catch(() => null);
        if (member?.roles.cache.has(config.mutedRoleId)) {
          await member.roles.remove(config.mutedRoleId);
        }
      }
    } catch {}
    getDb().prepare('DELETE FROM mutes WHERE guild_id = ? AND user_id = ?').run(row.guild_id, row.user_id);
  }
}

setInterval(processMuteExpiry, 30000);

client.once(Events.ClientReady, () => {
  console.log(`Logged in as ${client.user!.tag}`);
  processReminders();
  processMuteExpiry();
});

async function main() {
  await initDatabase();
  await deployCommands();
  await client.login(process.env.DISCORD_TOKEN);
}

main().catch((err) => {
  console.error('Startup error:', err);
  process.exit(1);
});
