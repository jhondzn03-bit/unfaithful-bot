import { config } from '../config.js';
import { readStore, writeStore } from '../lib/database.js';
import { parseArithmetic, requireText } from './helpers.js';

export function registerOwner(register) {
  register('eval', 'OWNER', 'Eval restringido: solo acepta aritmética; nunca ejecuta JavaScript.', (ctx) =>
    ctx.reply(`🧮 Resultado seguro: ${parseArithmetic(requireText(ctx, '<expresión aritmética>'))}`), { owner: true });
  register('restart', 'OWNER', 'Reinicia el proceso del bot de forma controlada.', async (ctx) => {
    await ctx.reply('🔄 Reiniciando el proceso…');
    process.emit('bot:restart');
  }, { owner: true });
  register('shutdown', 'OWNER', 'Apaga el proceso del bot.', async (ctx) => {
    await ctx.reply('🛑 Apagando el bot…');
    process.emit('bot:shutdown');
  }, { owner: true });
  register('broadcast', 'OWNER', 'Envía un aviso a los chats conocidos por el bot.', async (ctx) => {
    const message = requireText(ctx, '<mensaje>');
    const chats = await readStore('known-chats', []);
    const recipients = chats.filter((jid) => jid !== ctx.jid);
    if (!recipients.length) throw new Error('Aún no hay chats conocidos para enviar el aviso.');
    let sent = 0;
    for (const jid of recipients) {
      try {
        await ctx.sock.sendMessage(jid, { text: `${config.name}\n📣 Aviso del owner\n\n${message}` });
        sent++;
        await new Promise((resolve) => setTimeout(resolve, 1200));
      } catch (error) {
        ctx.logger.warn({ jid, error: error.message }, 'No se pudo enviar el aviso');
      }
    }
    await ctx.reply(`📣 Envío terminado: ${sent}/${recipients.length} chat(s).`);
  }, { owner: true });
  register('join', 'OWNER', 'Une al bot a un grupo mediante un enlace de invitación.', async (ctx) => {
    const match = requireText(ctx, '<enlace de invitación>').match(/(?:chat\.whatsapp\.com\/)?([A-Za-z0-9]{20,})/);
    if (!match) throw new Error('Enlace de invitación no válido.');
    const result = await ctx.sock.groupAcceptInvite(match[1]);
    await ctx.reply(`✅ Solicitud de ingreso procesada${result ? `: ${result}` : '.'}`);
  }, { owner: true });
  register('leave', 'OWNER', 'Saca al bot del grupo actual.', async (ctx) => {
    if (!ctx.isGroup) throw new Error('Usa este comando dentro del grupo que quieres abandonar.');
    await ctx.sock.groupLeave(ctx.jid);
    await ctx.reply('👋 El bot salió del grupo.');
  }, { owner: true, group: true });
  register('setprefix', 'OWNER', 'Cambia los prefijos principales del bot.', async (ctx) => {
    const prefix = requireText(ctx, '<prefijo>').trim();
    if (prefix.length > 3 || !/^[./!#$%&+-]+$/.test(prefix)) throw new Error('Usa entre 1 y 3 caracteres de prefijo seguros.');
    const settings = await readStore('global', {});
    settings.prefixes = [prefix];
    await writeStore('global', settings);
    ctx.prefixes = settings.prefixes;
    await ctx.reply(`✅ Prefijo actualizado: ${prefix}`);
  }, { owner: true });
}
