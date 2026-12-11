import os from 'node:os';
import { config } from '../config.js';
import { formatDuration } from './helpers.js';

export function registerInformation(register) {
  register('ping', 'INFORMATION', 'Mide el tiempo de respuesta.', async (ctx) => {
    const started = Date.now();
    await ctx.reply(`🏓 Pong · ${Date.now() - started} ms`);
  });
  register('runtime', 'INFORMATION', 'Muestra el tiempo activo del bot.', (ctx) =>
    ctx.reply(`⏱️ Activo durante ${formatDuration(process.uptime())}.`));
  register('server', 'INFORMATION', 'Muestra información básica del servidor.', (ctx) =>
    ctx.reply(`🖥️ ${os.type()} ${os.release()} · ${os.arch()}\nNode ${process.version} · RAM ${(os.totalmem() / 1024 ** 3).toFixed(1)} GB`));
  register('owner', 'INFORMATION', 'Muestra el contacto del owner.', (ctx) =>
    ctx.reply(`👑 Owner: @${config.owner}`, { mentions: [`${config.owner}@s.whatsapp.net`] }));
  register('botinfo', 'INFORMATION', 'Muestra estado y detalles del bot.', (ctx) =>
    ctx.reply(`🌹 ${config.name}\nVersión 1.0.0 · Node.js ${process.version}\nPrefijos: ${config.prefixes.join(' ')}`));
  register('script', 'INFORMATION', 'Muestra el enlace de documentación configurado.', (ctx) =>
    ctx.reply(process.env.SCRIPT_URL
      ? `📚 Documentación: ${process.env.SCRIPT_URL}`
      : '📚 No hay un enlace de documentación configurado (SCRIPT_URL).'));
}
