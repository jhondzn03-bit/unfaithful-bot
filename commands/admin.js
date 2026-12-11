import { config } from '../config.js';
import { getMedia, groupSettings, mentions, requireText, setGroupSettings } from './helpers.js';
import { assertAdmin, assertGroup } from './group.js';

export function registerAdmin(register) {
  const toggles = [
    ['antilink', 'antiLink', 'Eliminación automática de enlaces'],
    ['antibot', 'antiBot', 'Filtro de invitaciones promocionales a bots'],
    ['welcome', 'welcome', 'Mensajes de bienvenida'],
    ['goodbye', 'goodbye', 'Mensajes de despedida'],
  ];
  for (const [command, key, label] of toggles) {
    register(command, 'ADMIN', `Activa o desactiva ${label.toLowerCase()}.`, async (ctx) => {
      assertAdmin(ctx);
      const current = await groupSettings(ctx.jid);
      const value = !current[key];
      await setGroupSettings(ctx.jid, { [key]: value });
      await ctx.reply(`${value ? '✅ Activado' : '⛔ Desactivado'}: ${label}.`);
    }, { admin: true, group: true });
  }
  register('setname', 'ADMIN', 'Cambia el nombre del grupo.', async (ctx) => {
    assertAdmin(ctx);
    await ctx.sock.groupUpdateSubject(ctx.jid, requireText(ctx, '<nuevo nombre>').slice(0, 100));
    await ctx.reply('✅ Nombre del grupo actualizado.');
  }, { admin: true, group: true });
  register('setdesc', 'ADMIN', 'Cambia la descripción del grupo.', async (ctx) => {
    assertAdmin(ctx);
    await ctx.sock.groupUpdateDescription(ctx.jid, requireText(ctx, '<nueva descripción>').slice(0, 2000));
    await ctx.reply('✅ Descripción del grupo actualizada.');
  }, { admin: true, group: true });
  register('setpp', 'ADMIN', 'Cambia la foto del grupo usando una imagen adjunta o citada.', async (ctx) => {
    assertAdmin(ctx);
    const media = await getMedia(ctx);
    if (!media || !media.mimetype.startsWith('image/')) throw new Error('Adjunta o responde a una imagen.');
    await ctx.sock.updateProfilePicture(ctx.jid, media.buffer);
    await ctx.reply('✅ Foto del grupo actualizada.');
  }, { admin: true, group: true });
  register('warn', 'ADMIN', 'Registra una advertencia a una persona mencionada.', async (ctx) => {
    assertAdmin(ctx);
    const target = mentions(ctx.text)[0] || ctx.quotedParticipant;
    if (!target) throw new Error(`Uso: ${ctx.prefix}warn @persona [motivo]`);
    const settings = await groupSettings(ctx.jid);
    const key = target.split('@')[0];
    settings.warnings[key] = (settings.warnings[key] || 0) + 1;
    await setGroupSettings(ctx.jid, settings);
    await ctx.reply(`⚠️ @${key} tiene ${settings.warnings[key]} advertencia(s).${ctx.text.replace(/@\d{5,16}/g, '').trim() ? ` Motivo: ${ctx.text.replace(/@\d{5,16}/g, '').trim()}` : ''}`, { mentions: [target] });
  }, { admin: true, group: true });
  register('warnings', 'ADMIN', 'Consulta las advertencias de una persona.', async (ctx) => {
    assertGroup(ctx);
    const target = mentions(ctx.text)[0] || ctx.quotedParticipant;
    if (!target) throw new Error(`Uso: ${ctx.prefix}warnings @persona`);
    const count = (await groupSettings(ctx.jid)).warnings[target.split('@')[0]] || 0;
    await ctx.reply(`⚠️ @${target.split('@')[0]}: ${count} advertencia(s).`, { mentions: [target] });
  }, { group: true });
  register('delete', 'ADMIN', 'Elimina el mensaje citado (si WhatsApp lo permite).', async (ctx) => {
    assertAdmin(ctx);
    const stanzaId = ctx.message.message?.extendedTextMessage?.contextInfo?.stanzaId;
    const participant = ctx.message.message?.extendedTextMessage?.contextInfo?.participant;
    if (!stanzaId) throw new Error('Responde al mensaje que quieres eliminar.');
    await ctx.sock.sendMessage(ctx.jid, { delete: { remoteJid: ctx.jid, fromMe: participant === ctx.sock.user?.id, id: stanzaId, ...(participant ? { participant } : {}) } });
    await ctx.reply('🗑️ Solicitud de eliminación enviada.');
  }, { admin: true, group: true });
}

export async function handleGroupEvent(sock, event) {
  if (!['add', 'remove'].includes(event.action)) return;
  const settings = await groupSettings(event.id);
  const enabled = event.action === 'add' ? settings.welcome : settings.goodbye;
  if (!enabled) return;
  for (const participant of event.participants || []) {
    const name = participant.split('@')[0];
    const message = event.action === 'add' ? `👋 Bienvenido/a @${name} al grupo.` : `👋 @${name} ha salido del grupo.`;
    await sock.sendMessage(event.id, { text: `${config.name}\n${message}`, mentions: [participant] });
  }
}
