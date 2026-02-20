import { SlashCommandBuilder } from 'discord.js';
import { getDb } from '../database';
import {
  getCoins,
  addCoins,
  setCoins,
  transferCoins,
  robCoins,
  setLastWork,
  getLastWork,
  setLastRob,
  getLastRob,
  getShopItems,
  buyItem,
  getInventory,
  getCoinsLeaderboard,
} from '../economy';
import { createEmbed, successEmbed, errorEmbed } from '../embeds';

const WORK_COOLDOWN = 3600;
const ROB_COOLDOWN = 1800;
const WORK_EARN = { min: 20, max: 80 };

export const balanceCmd = new SlashCommandBuilder()
  .setName('balance')
  .setDescription('View your coin balance')
  .addUserOption((o) => o.setName('user').setDescription('User to check (default: you)'))
  .toJSON();

export const payCmd = new SlashCommandBuilder()
  .setName('pay')
  .setDescription('Send coins to another user')
  .addUserOption((o) => o.setName('user').setDescription('User to pay').setRequired(true))
  .addIntegerOption((o) => o.setName('amount').setDescription('Amount to send').setRequired(true).setMinValue(1))
  .toJSON();

export const robCmd = new SlashCommandBuilder()
  .setName('rob')
  .setDescription('Attempt to rob another user')
  .addUserOption((o) => o.setName('user').setDescription('User to rob').setRequired(true))
  .toJSON();

export const workCmd = new SlashCommandBuilder()
  .setName('work')
  .setDescription('Work to earn coins')
  .toJSON();

export const shopCmd = new SlashCommandBuilder()
  .setName('shop')
  .setDescription('Browse the shop')
  .toJSON();

export const inventoryCmd = new SlashCommandBuilder()
  .setName('inventory')
  .setDescription('View your inventory')
  .addUserOption((o) => o.setName('user').setDescription('User to check (default: you)'))
  .toJSON();

export const buyCmd = new SlashCommandBuilder()
  .setName('buy')
  .setDescription('Buy an item from the shop')
  .addStringOption((o) =>
    o.setName('item').setDescription('Item ID (e.g. hat, fish_rod)').setRequired(true)
  )
  .toJSON();

export const coinleaderboardCmd = new SlashCommandBuilder()
  .setName('cointop')
  .setDescription('Top users by coins')
  .addIntegerOption((o) => o.setName('page').setDescription('Page number').setMinValue(1))
  .toJSON();

export function handleBalance(guildId: string, userId: string, userTag: string, targetId?: string, targetTag?: string) {
  const db = getDb();
  const id = targetId ?? userId;
  const tag = targetTag ?? userTag;
  const { coins, bank } = getCoins(db, guildId, id);
  return createEmbed({
    title: `💰 ${tag}'s Balance`,
    description: `**Pocket:** ${coins.toLocaleString()} coins\n**Bank:** ${bank.toLocaleString()} coins\n**Total:** ${(coins + bank).toLocaleString()} coins`,
    color: 'primary',
  });
}

export function handlePay(guildId: string, fromId: string, toId: string, amount: number, fromTag: string, toTag: string) {
  const db = getDb();
  if (fromId === toId) return { success: false, message: 'You cannot pay yourself.' };
  const ok = transferCoins(db, guildId, fromId, toId, amount);
  if (!ok) return { success: false, message: 'Invalid amount or insufficient coins.' };
  return { success: true, message: `Successfully sent **${amount.toLocaleString()}** coins to **${toTag}**.` };
}

export function handleRob(guildId: string, robberId: string, victimId: string, robberTag: string, victimTag: string) {
  const db = getDb();
  if (robberId === victimId) return { success: false, message: 'You cannot rob yourself.' };

  const now = Math.floor(Date.now() / 1000);
  const lastRob = getLastRob(db, guildId, robberId);
  if (now - lastRob < ROB_COOLDOWN) {
    const wait = ROB_COOLDOWN - (now - lastRob);
    return { success: false, message: `You need to wait **${Math.ceil(wait / 60)}** minutes before robbing again.` };
  }

  const victim = getCoins(db, guildId, victimId);
  if (victim.coins < 50) return { success: false, message: `${victimTag} doesn't have enough coins to rob (min 50).` };

  const maxRob = Math.min(victim.coins, Math.floor(victim.coins * 0.4));
  const amount = Math.max(10, Math.floor(Math.random() * maxRob) + 1);
  const successChance = 0.4;
  const roll = Math.random();

  setLastRob(db, guildId, robberId);

  if (roll < successChance) {
    robCoins(db, guildId, robberId, victimId, amount);
    return { success: true, robbed: amount, message: `You successfully robbed **${amount.toLocaleString()}** coins from **${victimTag}**!` };
  } else {
    const robberBalance = getCoins(db, guildId, robberId).coins;
    const fine = Math.min(30, robberBalance);
    if (fine > 0) {
      setCoins(db, guildId, robberId, robberBalance - fine);
      addCoins(db, guildId, victimId, fine);
    }
    return { success: false, caught: true, message: `You got caught! You paid **${fine}** coins to **${victimTag}** as a fine.` };
  }
}

export function handleWork(guildId: string, userId: string, userTag: string) {
  const db = getDb();
  const now = Math.floor(Date.now() / 1000);
  const lastWork = getLastWork(db, guildId, userId);
  if (now - lastWork < WORK_COOLDOWN) {
    const wait = WORK_COOLDOWN - (now - lastWork);
    return { success: false, message: `You're too tired. Rest for **${Math.ceil(wait / 60)}** more minutes.` };
  }

  const earn = Math.floor(Math.random() * (WORK_EARN.max - WORK_EARN.min + 1)) + WORK_EARN.min;
  addCoins(db, guildId, userId, earn);
  setLastWork(db, guildId, userId);

  const jobs = ['cleaned the streets', 'delivered packages', 'walked dogs', 'fixed bikes', 'baked bread', 'mowed lawns', 'walked dogs', 'tutored kids'];
  const job = jobs[Math.floor(Math.random() * jobs.length)];
  return { success: true, earn, job, message: `You ${job} and earned **${earn}** coins!` };
}

export function handleShop() {
  const db = getDb();
  const items = getShopItems(db);
  const list = items.map((i) => `**${i.emoji} ${i.name}** (\`${i.id}\`) — ${i.price.toLocaleString()} coins\n  ${i.description ?? ''}`).join('\n\n');
  return createEmbed({
    title: '🛒 Shop',
    description: list || '*No items available.*',
    color: 'primary',
    footer: 'Use /buy <item_id> to purchase.',
  });
}

export function handleInventory(guildId: string, userId: string, userTag: string, targetId?: string, targetTag?: string) {
  const db = getDb();
  const id = targetId ?? userId;
  const tag = targetTag ?? userTag;
  const items = getInventory(db, guildId, id);
  const list = items.length === 0
    ? '*Empty.*'
    : items.map((i) => `${i.emoji} **${i.name}** x${i.quantity}`).join('\n');
  return createEmbed({
    title: `🎒 ${tag}'s Inventory`,
    description: list,
    color: 'primary',
  });
}

export function handleBuy(guildId: string, userId: string, itemId: string) {
  const db = getDb();
  const ok = buyItem(db, guildId, userId, itemId.toLowerCase());
  if (!ok) return { success: false, message: 'Item not found or insufficient coins.' };
  return { success: true, message: `You bought **${itemId}**! Check your /inventory.` };
}

export async function handleCoinLeaderboard(client: import('discord.js').Client, guildId: string, guildName: string, page: number) {
  const db = getDb();
  const PAGE_SIZE = 10;
  const all = db.prepare('SELECT COUNT(DISTINCT user_id) as c FROM user_coins WHERE guild_id = ?').get(guildId) as { c: number };
  const total = all.c;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const p = Math.min(Math.max(1, page), totalPages);
  const offset = (p - 1) * PAGE_SIZE;

  const entries = getCoinsLeaderboard(db, guildId, PAGE_SIZE, offset);
  const lines = await Promise.all(
    entries.map(async (e, i) => {
      try {
        const user = await client.users.fetch(e.userId).catch(() => null);
        const tag = user?.tag ?? 'Unknown#0000';
        return `**${offset + i + 1}.** ${tag} — ${(e.coins + e.bank).toLocaleString()} coins`;
      } catch {
        return `**${offset + i + 1}.** Unknown — ${(e.coins + e.bank).toLocaleString()} coins`;
      }
    })
  );

  return createEmbed({
    title: `💰 ${guildName} — Richest Members`,
    description: lines.length ? lines.join('\n') : '*No one has coins yet.*',
    color: 'primary',
    footer: `Page ${p}/${totalPages}`,
  });
}
