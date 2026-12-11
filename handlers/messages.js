import { config } from '../config.js';
import { readStore } from '../lib/database.js';
import { normalizeNumber } from '../lib/security.js';
import { allowRequest } from '../lib/rate-limit.js';
import { commandRegistry, categories } from '../commands/index.js';
import { groupSettings } from '../commands/helpers.js';

const categoryNames = new Map(categories.map((category) => [category.toLowerCase(), category]));
const linkPattern = /(?:https?:\/\/|www\.|chat\.whatsapp\.com\/|t\.me\/|discord\.gg\/)/i;
const botPromoPattern = /(?:wa\.me\/.*bot|t\.me\/[^\s]*bot|discord\.gg\/[^\s]*bot)/i;

function unwrap(message = {}) {
  let content = message;
  for (let i = 0; i < 4; i++) {
    content = content.ephemeralMessage?.message || content.viewOnceMessage?.message ||
      content.viewOnceMessageV2?.message || content.documentWithCaptionMessage?.message || content;
  }
  return content;
}

function messageText(content) {
  const message = unwrap(content);
  return message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption ||
    message.documentMessage?.caption ||
    message.buttonsResponseMessage?.selectedButtonId ||
    message.templateButtonReplyMessage?.selectedId ||
    message.listResponseMessage?.singleSelectReply?.selectedRowId ||
    '';
}

function senderIsAdmin(metadata, sender) {
  const user = normalizeNumber(sender);
  return Boolean(metadata?.participants?.some((participant) =>
    normalizeNumber(participant.id) === user && ['admin', 'superadmin'].includes(participant.admin)));
}

async function sendMenu(ctx, categoryName = '') {
  const category = categoryNames.get(categoryName.toLowerCase());
  if (categoryName && !category) throw new Error(`Categoría desconocida. Opciones: ${categories.join(', ')}`);
  if (category) {
    const entries = [...commandRegistry.values()].filter((item) => item.category === category);
    const text = `${config.name}\n\n${category}\n${entries.map((item) => `${ctx.prefix}${item.name} — ${item.description}`).join('\n')}`;
    const sections = [{
      title: 'Comandos',
      rows: entries.map((item) => ({ title: `${ctx.prefix}${item.name}`, description: item.description.slice(0, 70), rowId: `${ctx.prefix}${item.name}` })),
    }];
    try {
      await ctx.sock.sendMessage(ctx.jid, { title: config.name, text, footer: `${config.name}`, buttonText: 'Ver comandos', sections }, { quoted: ctx.message });
    } catch (error) {
      ctx.logger.warn({ error: error.message }, 'Lista interactiva no compatible; usando texto');
      await ctx.reply(text);
    }
    return;
  }
  const global = await readStore('global', {});
  const now = new Intl.DateTimeFormat('es-SV', { dateStyle: 'medium', timeStyle: 'short', timeZone: config.timezone }).format(new Date());
  const stats = `Comandos: ${commandRegistry.size} · Uptime: ${Math.floor(process.uptime() / 60)} min`;
  const caption = `👑 ${config.name}\nOwner: @${config.owner}\n📅 ${now}\n📊 ${stats}\n\nElige una categoría para explorar el menú.`;
  try {
    const { cleanup, renderTextImage } = await import('../commands/helpers.js');
    const rendered = await renderTextImage({ text: `${config.name}\nAsistente modular de WhatsApp\n${categories.length} categorías · ${commandRegistry.size} comandos`, background: '0x3e1b31', width: 1000, height: 420, fontSize: 40 });
    try {
      await ctx.sock.sendMessage(ctx.jid, { image: rendered.buffer, caption }, { quoted: ctx.message });
    } finally { await cleanup(rendered.file); }
  } catch (error) {
    ctx.logger.warn({ error: error.message }, 'No se pudo generar la imagen del menú');
  }
  const sections = [{
    title: 'Categorías',
    rows: categories.map((item) => ({ title: item, description: `${[...commandRegistry.values()].filter((entry) => entry.category === item).length} comandos`, rowId: `${ctx.prefix}menu ${item.toLowerCase()}` })),
  }];
  const list = { title: config.name, text: caption, footer: `${config.name} · Prefijos ${global.prefixes?.join(' ') || config.prefixes.join(' ')}`, buttonText: 'Abrir categorías', sections, mentions: [`${config.owner}@s.whatsapp.net`] };
  try {
    await ctx.sock.sendMessage(ctx.jid, list, { quoted: ctx.message });
  } catch (error) {
    ctx.logger.warn({ error: error.message }, 'Lista interactiva no compatible; usando menú de texto');
    await ctx.reply(`${caption}\n\n${categories.map((item) => `• ${item}: ${ctx.prefix}menu ${item.toLowerCase()}`).join('\n')}`, { mentions: [`${config.owner}@s.whatsapp.net`] });
  }
}

export async function handleMessage(sock, message, logger, knownChats) {
  if (!message?.message || message.key.fromMe) return;
  const jid = message.key.remoteJid;
  if (!jid || jid === 'status@broadcast' || jid.endsWith('@newsletter')) return;
  knownChats.add(jid);
  const text = messageText(message.message).trim();
  const sender = message.key.participant || jid;
  const isOwner = normalizeNumber(sender) === config.owner;
  const isGroup = jid.endsWith('@g.us');
  let metadata = null;
  let isAdmin = false;
  if (isGroup) {
    try {
      metadata = await sock.groupMetadata(jid);
      isAdmin = senderIsAdmin(metadata, sender);
    } catch (error) {
      logger.warn({ jid, error: error.message }, 'No se pudo obtener metadata del grupo');
    }
  }
  const settings = isGroup ? await groupSettings(jid) : {};
  const global = await readStore('global', {});
  const prefixes = settings.prefix ? [settings.prefix] : global.prefixes || config.prefixes;
  const prefix = prefixes.find((candidate) => text.startsWith(candidate));
  const reply = async (content, options = {}) =>
    sock.sendMessage(jid, { text: `${config.name}\n${content}`, ...options }, { quoted: message });
  const baseCtx = {
    sock, message, jid, sender, isOwner, isGroup, isAdmin, metadata, logger,
    prefix: prefix || config.prefixes[0], prefixes,
    text: '', command: '', quotedParticipant: message.message?.extendedTextMessage?.contextInfo?.participant,
    reply,
  };

  if (isGroup && settings.antiLink && linkPattern.test(text) && !isAdmin && !isOwner) {
    try {
      await sock.sendMessage(jid, { delete: { remoteJid: jid, fromMe: false, id: message.key.id, participant: sender } });
      await reply('🚫 Los enlaces están desactivados en este grupo.');
    } catch (error) {
      logger.warn({ jid, error: error.message }, 'No se pudo moderar un enlace');
    }
    return;
  }
  if (isGroup && settings.antiBot && botPromoPattern.test(text) && !isAdmin && !isOwner) {
    try {
      await sock.sendMessage(jid, { delete: { remoteJid: jid, fromMe: false, id: message.key.id, participant: sender } });
      await reply('🚫 Se eliminó una invitación a servicios de bots.');
    } catch (error) {
      logger.warn({ jid, error: error.message }, 'No se pudo moderar una invitación');
    }
    return;
  }
  if (!prefix) return;
  const [commandName, ...args] = text.slice(prefix.length).trim().split(/\s+/);
  if (!commandName) return sendMenu({ ...baseCtx, prefix });
  const command = commandName.toLowerCase();
  const ctx = { ...baseCtx, prefix, command, text: args.join(' '), args };
  if (command === 'menu' || command === 'help') {
    if (!allowRequest(`${jid}:${sender}`)) return reply('⏳ Límite de comandos alcanzado. Espera un minuto.');
    return sendMenu(ctx, ctx.text);
  }
  const entry = commandRegistry.get(command);
  if (!entry) return;
  if (entry.owner && !isOwner) return reply('⛔ Comando exclusivo del owner.');
  if (entry.group && !isGroup) return reply('👥 Este comando solo funciona en grupos.');
  if (entry.admin && !isAdmin && !isOwner) return reply('⛔ Necesitas ser administrador del grupo.');
  if (!allowRequest(`${jid}:${sender}`)) return reply('⏳ Límite de comandos alcanzado. Espera un minuto.');
  try {
    await entry.handler(ctx);
  } catch (error) {
    logger.error({ command, jid, error: error.message }, 'Falló un comando');
    await reply(`❌ ${error.message || 'Ocurrió un error inesperado.'}`);
  }
}

export async function persistKnownChats(chats) {
  const { writeStore } = await import('../lib/database.js');
  await writeStore('known-chats', [...chats].slice(-1000));
}

export { messageText };
