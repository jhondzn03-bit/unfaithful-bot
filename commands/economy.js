import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { randomInt, setUserData, userData } from './helpers.js';

const shopItems = [
  { id: 'rose', name: 'Rosa', price: 80 },
  { id: 'crown', name: 'Corona', price: 350 },
  { id: 'ticket', name: 'Boleto de aventura', price: 600 },
];

export function registerEconomy(register) {
  register('daily', 'ECONOMY', 'Reclama tu recompensa diaria (una vez cada 24 horas).', async (ctx) => {
    const user = await userData(ctx.sender);
    const wait = 86_400_000 - (Date.now() - user.lastDaily);
    if (wait > 0) throw new Error(`Vuelve en ${Math.ceil(wait / 3_600_000)} hora(s).`);
    const reward = randomInt(100, 250);
    user.balance += reward;
    user.lastDaily = Date.now();
    await setUserData(ctx.sender, user);
    await ctx.reply(`💰 Recompensa diaria: +${reward} monedas.\nSaldo: ${user.balance}`);
  });
  register('weekly', 'ECONOMY', 'Reclama tu recompensa semanal (una vez cada 7 días).', async (ctx) => {
    const user = await userData(ctx.sender);
    const wait = 604_800_000 - (Date.now() - user.lastWeekly);
    if (wait > 0) throw new Error(`Vuelve en ${Math.ceil(wait / 86_400_000)} día(s).`);
    user.balance += 1000;
    user.lastWeekly = Date.now();
    await setUserData(ctx.sender, user);
    await ctx.reply(`🎁 Recompensa semanal: +1000 monedas.\nSaldo: ${user.balance}`);
  });
  register('work', 'ECONOMY', 'Trabaja para ganar monedas (cada 30 minutos).', async (ctx) => {
    const user = await userData(ctx.sender);
    const wait = 1_800_000 - (Date.now() - user.lastWork);
    if (wait > 0) throw new Error(`Vuelve en ${Math.ceil(wait / 60_000)} minuto(s).`);
    const reward = randomInt(20, 100);
    user.balance += reward;
    user.lastWork = Date.now();
    await setUserData(ctx.sender, user);
    await ctx.reply(`🛠️ Ganaste ${reward} monedas.\nSaldo: ${user.balance}`);
  });
  register('balance', 'ECONOMY', 'Consulta el saldo de monedas.', async (ctx) => {
    const user = await userData(ctx.sender);
    await ctx.reply(`💰 Saldo: ${user.balance} monedas.`);
  });
  register('inventory', 'ECONOMY', 'Consulta los objetos que has comprado.', async (ctx) => {
    const user = await userData(ctx.sender);
    const items = user.inventory.length ? user.inventory.map((id) => shopItems.find((item) => item.id === id)?.name || id).join(', ') : 'Vacío';
    await ctx.reply(`🎒 Inventario: ${items}`);
  });
  register('shop', 'ECONOMY', 'Consulta la tienda o compra: shop buy <id>.', async (ctx) => {
    const [action, id] = ctx.text.trim().split(/\s+/);
    if (action !== 'buy') {
      await ctx.reply(`🏪 Tienda\n${shopItems.map((item) => `${item.id}: ${item.name} — ${item.price} monedas`).join('\n')}\n\nComprar: ${ctx.prefix}shop buy <id>`);
      return;
    }
    const item = shopItems.find((entry) => entry.id === id);
    if (!item) throw new Error('Artículo no encontrado.');
    const user = await userData(ctx.sender);
    if (user.balance < item.price) throw new Error('No tienes monedas suficientes.');
    user.balance -= item.price;
    user.inventory.push(item.id);
    await setUserData(ctx.sender, user);
    await ctx.reply(`✅ Compraste ${item.name}. Saldo: ${user.balance} monedas.`);
  });
  register('leaderboard', 'ECONOMY', 'Muestra los cinco mayores saldos registrados.', async (ctx) => {
    const directory = path.join(config.root, 'database');
    let files = [];
    try { files = await readdir(directory); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const users = [];
    for (const file of files.filter((name) => name.startsWith('user-') && name.endsWith('.json'))) {
      try {
        const user = JSON.parse(await (await import('node:fs/promises')).readFile(path.join(directory, file), 'utf8'));
        users.push({ id: file.slice(5, -5), balance: Number(user.balance) || 0 });
      } catch (error) {
        ctx.logger.warn({ file, error: error.message }, 'No se pudo leer registro de economía');
      }
    }
    const top = users.sort((a, b) => b.balance - a.balance).slice(0, 5);
    await ctx.reply(top.length ? `🏆 Leaderboard\n${top.map((user, index) => `${index + 1}. ${user.id.slice(-12)} — ${user.balance}`).join('\n')}` : '🏆 Aún no hay jugadores registrados.');
  });
}
