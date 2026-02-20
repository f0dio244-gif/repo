import { Message } from 'discord.js';
import { getGuildConfig } from './config';
import { handleBalance, handlePay, handleRob, handleWork, handleShop, handleInventory, handleBuy, handleCoinLeaderboard } from './commands/economy';
import { handleSlots, handleDaily, handleFish, handleTrivia, handlePuzzle, handleRps, handleDab, handleFortune } from './commands/minigames';
import { handleJoke, handleMeme, handle8ball, handleFact, handleCompliment, handleInsult } from './commands/fun';
import { handleRank, handleLeaderboard } from './commands/leveling';
import { handleServerInfo, handleUserInfo } from './commands/utility';
import { parseAndScheduleReminder } from './commands/utility';
import { handleHelp } from './commands/help';
import { getDb } from './database';
import { createEmbed, successEmbed, errorEmbed } from './embeds';
import { setTrivia, setPuzzle, genId } from './pending';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

type Client = import('discord.js').Client;

export async function handlePrefixCommand(message: Message, prefix: string, client: Client): Promise<boolean> {
  const content = message.content.trim();
  if (!content.toLowerCase().startsWith(prefix.toLowerCase())) return false;

  const rest = content.slice(prefix.length).trim();
  const match = rest.match(/^(\S+)(?:\s+(.*))?$/s);
  if (!match) return false;

  const cmd = match[1].toLowerCase();
  const argsStr = match[2]?.trim() ?? '';
  const args = argsStr ? argsStr.split(/\s+/) : [];
  const mentions = message.mentions.users;

  const reply = async (opts: { embeds?: import('discord.js').EmbedBuilder[]; content?: string; components?: import('discord.js').ActionRowBuilder<import('discord.js').ButtonBuilder>[] }) => {
    await message.reply(opts as import('discord.js').MessageReplyOptions).catch(() => {});
  };

  const guild = message.guild!;
  const guildId = guild.id;
  const userId = message.author.id;
  const userTag = message.author.tag;

  const getMentionedUser = () => mentions.first() ?? null;
  const getMentionedUserOrSelf = () => mentions.first() ?? message.author;

  try {
    switch (cmd) {
      case 'balance':
      case 'bal': {
        const target = getMentionedUserOrSelf();
        const embed = handleBalance(guildId, userId, userTag, target.id, target.tag);
        await reply({ embeds: [embed] });
        break;
      }
      case 'pay':
      case 'give': {
        const target = getMentionedUser();
        const amount = parseInt(args.find(a => /^\d+$/.test(a)) ?? '0', 10);
        if (!target || amount <= 0) {
          await reply({ embeds: [errorEmbed('Usage', `\`${prefix}pay @user <amount>\``)] });
          break;
        }
        const result = handlePay(guildId, userId, target.id, amount, userTag, target.tag);
        if (!result.success) await reply({ embeds: [errorEmbed('Error', result.message!)] });
        else await reply({ embeds: [successEmbed('Payment Sent', result.message!)] });
        break;
      }
      case 'rob':
      case 'steal': {
        const target = getMentionedUser();
        if (!target) {
          await reply({ embeds: [errorEmbed('Usage', `\`${prefix}rob @user\``)] });
          break;
        }
        const result = handleRob(guildId, userId, target.id, userTag, target.tag);
        const color = result.success ? 'success' : 'error';
        await reply({ embeds: [createEmbed({ title: result.success ? '💰 Robbed!' : '🚨 Caught!', description: result.message!, color })] });
        break;
      }
      case 'work': {
        const result = handleWork(guildId, userId, userTag);
        if (!result.success) await reply({ embeds: [errorEmbed('Too Tired', result.message!)] });
        else await reply({ embeds: [successEmbed('Work Complete', result.message!)] });
        break;
      }
      case 'shop': {
        const embed = handleShop();
        await reply({ embeds: [embed] });
        break;
      }
      case 'inventory':
      case 'inv': {
        const target = getMentionedUserOrSelf();
        const embed = handleInventory(guildId, userId, userTag, target.id, target.tag);
        await reply({ embeds: [embed] });
        break;
      }
      case 'buy': {
        const itemId = args[0];
        if (!itemId) {
          await reply({ embeds: [errorEmbed('Usage', `\`${prefix}buy <item_id>\``)] });
          break;
        }
        const result = handleBuy(guildId, userId, itemId);
        if (!result.success) await reply({ embeds: [errorEmbed('Purchase Failed', result.message!)] });
        else await reply({ embeds: [successEmbed('Purchase Complete', result.message!)] });
        break;
      }
      case 'cointop':
      case 'ctop': {
        const page = parseInt(args[0] ?? '1', 10) || 1;
        const embed = await handleCoinLeaderboard(client, guildId, guild.name, page);
        await reply({ embeds: [embed] });
        break;
      }
      case 'slots': {
        const result = handleSlots(guildId, userId, userTag);
        if (typeof result === 'object' && 'success' in result && !result.success) {
          await reply({ embeds: [errorEmbed('Slots', result.message!)] });
        } else {
          await reply({ embeds: [result as import('discord.js').EmbedBuilder] });
        }
        break;
      }
      case 'daily': {
        const result = handleDaily(guildId, userId, userTag);
        if (typeof result === 'object' && 'success' in result && !result.success) {
          await reply({ embeds: [errorEmbed('Daily', result.message!)] });
        } else {
          await reply({ embeds: [result as import('discord.js').EmbedBuilder] });
        }
        break;
      }
      case 'fish': {
        const result = handleFish(guildId, userId, userTag);
        if (typeof result === 'object' && 'success' in result && !result.success) {
          await reply({ embeds: [errorEmbed('Fishing', result.message!)] });
        } else {
          await reply({ embeds: [result as import('discord.js').EmbedBuilder] });
        }
        break;
      }
      case 'trivia': {
        const data = handleTrivia(guildId, userId);
        const id = genId();
        setTrivia(id, data.guildId, data.userId, data.answer, data.options);
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          data.options.slice(0, 4).map((opt: string, idx: number) =>
            new ButtonBuilder().setCustomId(`trivia:${id}:${idx}`).setLabel(opt.slice(0, 80)).setStyle(ButtonStyle.Primary)
          )
        );
        const embed = createEmbed({ title: '📚 Trivia', description: data.question, color: 'primary', footer: 'Pick an answer below.' });
        await reply({ embeds: [embed], components: [row] });
        break;
      }
      case 'puzzle': {
        const data = handlePuzzle(guildId, userId);
        const id = genId();
        setPuzzle(id, data.guildId, data.userId, data.word);
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`puzzle:${id}`).setLabel('Submit Answer').setStyle(ButtonStyle.Primary)
        );
        const embed = createEmbed({ title: '🧩 Puzzle', description: `Unscramble: **${data.scrambled}**`, color: 'primary', footer: 'Click the button to submit your answer.' });
        await reply({ embeds: [embed], components: [row] });
        break;
      }
      case 'rps': {
        const choice = args[0]?.toLowerCase();
        if (!['rock', 'paper', 'scissors'].includes(choice || '')) {
          await reply({ embeds: [errorEmbed('Usage', `\`${prefix}rps rock|paper|scissors\``)] });
          break;
        }
        const embed = handleRps(guildId, userId, choice!);
        await reply({ embeds: [embed] });
        break;
      }
      case 'dab': {
        const embed = handleDab(guildId, userId);
        await reply({ embeds: [embed] });
        break;
      }
      case 'fortune': {
        const embed = handleFortune(guildId, userId);
        await reply({ embeds: [embed] });
        break;
      }
      case 'joke': {
        const embed = handleJoke();
        await reply({ embeds: [embed] });
        break;
      }
      case 'meme': {
        const embed = handleMeme();
        await reply({ embeds: [embed] });
        break;
      }
      case '8ball': {
        const question = argsStr || 'Will I succeed?';
        const embed = handle8ball(question);
        await reply({ embeds: [embed] });
        break;
      }
      case 'fact': {
        const embed = handleFact();
        await reply({ embeds: [embed] });
        break;
      }
      case 'compliment': {
        const target = getMentionedUser();
        if (!target) {
          await reply({ embeds: [errorEmbed('Usage', `\`${prefix}compliment @user\``)] });
          break;
        }
        const embed = handleCompliment(target.tag, userTag);
        await reply({ embeds: [embed] });
        break;
      }
      case 'insult': {
        const target = getMentionedUser();
        if (!target) {
          await reply({ embeds: [errorEmbed('Usage', `\`${prefix}insult @user\``)] });
          break;
        }
        const embed = handleInsult(target.tag, userTag);
        await reply({ embeds: [embed] });
        break;
      }
      case 'rank': {
        const target = getMentionedUserOrSelf();
        const embed = handleRank(target.id, target.tag, target.displayAvatarURL({ size: 128 }), guildId);
        await reply({ embeds: [embed] });
        break;
      }
      case 'leaderboard':
      case 'lb': {
        const page = parseInt(args[0] ?? '1', 10) || 1;
        const embed = await handleLeaderboard(client, guildId, guild.name, page);
        await reply({ embeds: [embed] });
        break;
      }
      case 'serverinfo': {
        const embed = handleServerInfo(guild);
        await reply({ embeds: [embed] });
        break;
      }
      case 'userinfo': {
        const target = getMentionedUserOrSelf();
        const member = await guild.members.fetch(target.id).catch(() => null);
        if (!member) {
          await reply({ embeds: [errorEmbed('Error', 'User not found.')] });
          break;
        }
        const embed = handleUserInfo(member);
        await reply({ embeds: [embed] });
        break;
      }
      case 'remind': {
        const [timeStr, ...msgParts] = args;
        const msgContent = msgParts.join(' ');
        if (!timeStr || !msgContent) {
          await reply({ embeds: [errorEmbed('Usage', `\`${prefix}remind <time> <message>\` (e.g. 30m, 2h, 1d)`)] });
          break;
        }
        const result = parseAndScheduleReminder(getDb(), timeStr, msgContent, guildId, userId, message.channel!.id);
        if (!result.success) await reply({ embeds: [errorEmbed('Invalid Time', result.message)] });
        else await reply({ embeds: [successEmbed('Reminder Set', result.message!)] });
        break;
      }
      case 'help': {
        const embed = handleHelp(prefix);
        await reply({ embeds: [embed] });
        break;
      }
      default:
        return false;
    }
    return true;
  } catch (err) {
    await reply({ embeds: [errorEmbed('Error', 'Something went wrong. Try again.')] });
    throw err;
  }
}
