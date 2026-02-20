import { SlashCommandBuilder } from 'discord.js';
import { createEmbed } from '../embeds';
import { JOKES, FACTS, EIGHTBALL, COMPLIMENTS, INSULTS } from '../data/content';

export const jokeCmd = new SlashCommandBuilder()
  .setName('joke')
  .setDescription('Get a random joke')
  .toJSON();

export const memeCmd = new SlashCommandBuilder()
  .setName('meme')
  .setDescription('Get a random meme')
  .toJSON();

export const eightballCmd = new SlashCommandBuilder()
  .setName('8ball')
  .setDescription('Ask the magic 8-ball')
  .addStringOption((o) => o.setName('question').setDescription('Your question').setRequired(true))
  .toJSON();

export const factCmd = new SlashCommandBuilder()
  .setName('fact')
  .setDescription('Get a random fact')
  .toJSON();

export const complimentCmd = new SlashCommandBuilder()
  .setName('compliment')
  .setDescription('Send a compliment to someone')
  .addUserOption((o) => o.setName('user').setDescription('User to compliment').setRequired(true))
  .toJSON();

export const insultCmd = new SlashCommandBuilder()
  .setName('insult')
  .setDescription('Roast someone (all in good fun)')
  .addUserOption((o) => o.setName('user').setDescription('User to roast').setRequired(true))
  .toJSON();

export function handleJoke() {
  const joke = JOKES[Math.floor(Math.random() * JOKES.length)];
  return createEmbed({
    title: '😂 Joke',
    description: joke,
    color: 'primary',
  });
}

export function handleMeme() {
  const joke = JOKES[Math.floor(Math.random() * JOKES.length)];
  return createEmbed({
    title: '📷 Meme',
    description: joke,
    color: 'primary',
  });
}

export function handle8ball(question: string) {
  const answer = EIGHTBALL[Math.floor(Math.random() * EIGHTBALL.length)];
  return createEmbed({
    title: '🔮 Magic 8-Ball',
    description: `**Q:** ${question}\n\n**A:** ${answer}`,
    color: 'primary',
  });
}

export function handleFact() {
  const fact = FACTS[Math.floor(Math.random() * FACTS.length)];
  return createEmbed({
    title: '📚 Did You Know?',
    description: fact,
    color: 'info',
  });
}

export function handleCompliment(targetTag: string, authorTag: string) {
  const compliment = COMPLIMENTS[Math.floor(Math.random() * COMPLIMENTS.length)];
  return createEmbed({
    title: '💝 Compliment',
    description: `**${authorTag}** says to **${targetTag}**: ${compliment}`,
    color: 'success',
  });
}

export function handleInsult(targetTag: string, authorTag: string) {
  const insult = INSULTS[Math.floor(Math.random() * INSULTS.length)];
  return createEmbed({
    title: '🔥 Roast',
    description: `**${authorTag}** roasts **${targetTag}**: ${insult}`,
    color: 'warning',
  });
}
