import { SlashCommandBuilder } from 'discord.js';
import { getDb } from '../database';
import {
  getCoins,
  addCoins,
  setLastDaily,
  getLastDaily,
} from '../economy';
import { createEmbed, successEmbed, errorEmbed } from '../embeds';
import { TRIVIA, FORTUNES, FISH, SLOT_EMOJIS, WORDS } from '../data/content';

const DAILY_COOLDOWN = 86400;
const DAILY_MIN = 100;
const DAILY_MAX = 250;

export const slotsCmd = new SlashCommandBuilder()
  .setName('slots')
  .setDescription('Play the slot machine (costs 10 coins)')
  .toJSON();

export const dailyCmd = new SlashCommandBuilder()
  .setName('daily')
  .setDescription('Claim your daily coins')
  .toJSON();

export const fishCmd = new SlashCommandBuilder()
  .setName('fish')
  .setDescription('Go fishing (costs 5 coins)')
  .toJSON();

export const triviaCmd = new SlashCommandBuilder()
  .setName('trivia')
  .setDescription('Answer a trivia question for coins')
  .toJSON();

export const puzzleCmd = new SlashCommandBuilder()
  .setName('puzzle')
  .setDescription('Unscramble the word for coins')
  .toJSON();

export const rpsCmd = new SlashCommandBuilder()
  .setName('rps')
  .setDescription('Play rock-paper-scissors')
  .addStringOption((o) =>
    o.setName('choice').setDescription('Your choice').setRequired(true)
      .addChoices(
        { name: '🪨 Rock', value: 'rock' },
        { name: '📄 Paper', value: 'paper' },
        { name: '✂️ Scissors', value: 'scissors' }
      )
  )
  .toJSON();

export const dabCmd = new SlashCommandBuilder()
  .setName('dab')
  .setDescription('Dab for a chance at coins')
  .toJSON();

export const fortuneCmd = new SlashCommandBuilder()
  .setName('fortune')
  .setDescription('Get a random fortune')
  .toJSON();

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function handleSlots(guildId: string, userId: string, userTag: string) {
  const db = getDb();
  const { coins } = getCoins(db, guildId, userId);
  const cost = 10;
  if (coins < cost) return { success: false, message: `You need **${cost}** coins to play.` };

  const a = SLOT_EMOJIS[Math.floor(Math.random() * SLOT_EMOJIS.length)];
  const b = SLOT_EMOJIS[Math.floor(Math.random() * SLOT_EMOJIS.length)];
  const c = SLOT_EMOJIS[Math.floor(Math.random() * SLOT_EMOJIS.length)];

  addCoins(db, guildId, userId, -cost);
  let win = 0;
  if (a === b && b === c) {
    win = a === '7️⃣' ? 100 : a === '💎' ? 75 : 30;
  } else if (a === b || b === c || a === c) {
    win = 15;
  }

  addCoins(db, guildId, userId, win);
  const net = win - cost;
  const line = `[ ${a} | ${b} | ${c} ]`;
  return createEmbed({
    title: '🎰 Slots',
    description: `${line}\n\n${net >= 0 ? '**You won**' : '**You lost**'} **${Math.abs(net)}** coins!`,
    color: net >= 0 ? 'success' : 'error',
  });
}

export function handleDaily(guildId: string, userId: string, userTag: string) {
  const db = getDb();
  const now = Math.floor(Date.now() / 1000);
  const last = getLastDaily(db, guildId, userId);
  if (now - last < DAILY_COOLDOWN) {
    const wait = DAILY_COOLDOWN - (now - last);
    const hours = Math.floor(wait / 3600);
    const mins = Math.floor((wait % 3600) / 60);
    return { success: false, message: `Come back in **${hours}h ${mins}m** for your next daily.` };
  }

  const amount = Math.floor(Math.random() * (DAILY_MAX - DAILY_MIN + 1)) + DAILY_MIN;
  addCoins(db, guildId, userId, amount);
  setLastDaily(db, guildId, userId);

  return createEmbed({
    title: '📅 Daily Reward',
    description: `You claimed **${amount.toLocaleString()}** coins!\n\nCome back tomorrow for more.`,
    color: 'success',
  });
}

export function handleFish(guildId: string, userId: string, userTag: string) {
  const db = getDb();
  const { coins } = getCoins(db, guildId, userId);
  const cost = 5;
  if (coins < cost) return { success: false, message: `You need **${cost}** coins to fish.` };

  addCoins(db, guildId, userId, -cost);
  const totalWeight = FISH.reduce((s, f) => s + f.weight, 0);
  let r = Math.random() * totalWeight;
  let caught = FISH[0];
  for (const f of FISH) {
    r -= f.weight;
    if (r <= 0) { caught = f; break; }
  }

  addCoins(db, guildId, userId, caught.coins);
  return createEmbed({
    title: '🎣 Fishing',
    description: `You caught ${caught.emoji} **${caught.name}**!\n+**${caught.coins}** coins`,
    color: caught.coins > 0 ? 'success' : 'warning',
  });
}

export function handleTrivia(guildId: string, userId: string) {
  const t = TRIVIA[Math.floor(Math.random() * TRIVIA.length)];
  const [q, correct, ...wrong] = t;
  const options = shuffle([correct, ...wrong.slice(0, 3)]);
  return { question: q, answer: correct, options, guildId, userId };
}

export function checkTriviaAnswer(guildId: string, userId: string, userAnswer: string, storedAnswer: string): { correct: boolean; reward: number } {
  const correct = userAnswer === storedAnswer;
  const reward = correct ? Math.floor(Math.random() * 30) + 20 : 0;
  if (correct) {
    const db = getDb();
    addCoins(db, guildId, userId, reward);
  }
  return { correct, reward };
}

export function handlePuzzle(guildId: string, userId: string) {
  const word = WORDS[Math.floor(Math.random() * WORDS.length)];
  const scrambled = shuffle(word.split('')).join('');
  return { word: word.toLowerCase(), scrambled, guildId, userId };
}

export function checkPuzzleAnswer(guildId: string, userId: string, userAnswer: string, storedWord: string): { correct: boolean; reward: number } {
  const normalized = userAnswer.toLowerCase().trim();
  const correct = normalized === storedWord;
  const reward = correct ? Math.floor(Math.random() * 25) + 15 : 0;
  if (correct) {
    const db = getDb();
    addCoins(db, guildId, userId, reward);
  }
  return { correct, reward };
}

export function handleRps(guildId: string, userId: string, choice: string) {
  const db = getDb();
  const choices = ['rock', 'paper', 'scissors'];
  const bot = choices[Math.floor(Math.random() * 3)];
  const beats: Record<string, string> = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
  const win = beats[choice] === bot;
  const lose = beats[bot] === choice;
  const reward = win ? Math.floor(Math.random() * 20) + 10 : 0;
  if (win) addCoins(db, guildId, userId, reward);

  const emoji: Record<string, string> = { rock: '🪨', paper: '📄', scissors: '✂️' };
  let result = 'Draw!';
  if (win) result = `You win! +**${reward}** coins`;
  else if (lose) result = 'You lose!';

  return createEmbed({
    title: '✂️ Rock Paper Scissors',
    description: `You: ${emoji[choice]} ${choice}\nBot: ${emoji[bot]} ${bot}\n\n**${result}**`,
    color: win ? 'success' : lose ? 'error' : 'warning',
  });
}

export function handleDab(guildId: string, userId: string) {
  const db = getDb();
  const chance = 0.2;
  const reward = Math.floor(Math.random() * 15) + 5;
  const win = Math.random() < chance;
  if (win) addCoins(db, guildId, userId, reward);

  return createEmbed({
    title: '🕺 Dab',
    description: win
      ? `*dabs dramatically* You found **${reward}** coins on the floor!`
      : '*dabs dramatically* No coins this time. Try again!',
    color: win ? 'success' : 'primary',
  });
}

export function handleFortune(guildId: string, userId: string) {
  const db = getDb();
  const fortune = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
  const coinChance = 0.3;
  const coinReward = Math.floor(Math.random() * 20) + 5;
  const gotCoins = Math.random() < coinChance;
  if (gotCoins) addCoins(db, guildId, userId, coinReward);

  let desc = `*"${fortune}"*`;
  if (gotCoins) desc += `\n\n✨ Bonus: **${coinReward}** coins!`;

  return createEmbed({
    title: '🔮 Fortune',
    description: desc,
    color: 'primary',
  });
}
