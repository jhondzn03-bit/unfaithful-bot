import { normalizeNumber } from '../lib/security.js';
import { groupSettings, mentions, requireText, setGroupSettings } from './helpers.js';

function assertGroup(ctx) {
  if (!ctx.isGroup) throw new Error('Este comando solo funciona en grupos.');
}

function assertAdmin(ctx) {
  assertGroup(ctx);
  if (!ctx.isAdmin && !ctx.isOwner) throw new Error('Necesitas ser administrador del grupo.');
}

function numberJid(value) {
  const number = normalizeNumber(value);
  if (number.length < 7 || number.length > 15) throw new Error('Indica un número internacional válido, por ejemplo 50312345678.');
  return `${number}@s.whatsapp.net`;
}

export function registerGroup(register) {
  register('kick', 'GROUP', 'Expulsa a una persona mencionada o citada.', async (ctx) => {
    assertAdmin(ctx);
    const targets = mentions(ctx.text);
    if (!targets.length && ctx.quotedParticipant) targets.push(ctx.quotedParticipant);
    if (!targets.length) throw new Error(`Uso: ${ctx.prefix}kick @persona`);
    await ctx.sock.groupParticipantsUpdate(ctx.jid, targets, 'remove');
    await ctx.reply(`👋 Solicitud de expulsión enviada para ${targets.length} participante(s).`);
  }, { admin: true, group: true });
  register('add', 'GROUP', 'Invita un número al grupo.', async (ctx) => {
    assertAdmin(ctx);
    const jid = numberJid(requireText(ctx, '<número internacional>'));
    const result = await ctx.sock.groupParticipantsUpdate(ctx.jid, [jid], 'add');
    const status = result?.[0]?.status;
    await ctx.reply(status === '200' || status === 200 ? '✅ Participante añadido.' : `📨 Solicitud procesada (estado ${status || 'sin confirmación'}).`);
  }, { admin: true, group: true });
  register('promote', 'GROUP', 'Promueve a una persona a administrador.', async (ctx) => {
    assertAdmin(ctx);
    const targets = mentions(ctx.text);
    if (!targets.length && ctx.quotedParticipant) targets.push(ctx.quotedParticipant);
    if (!targets.length) throw new Error(`Uso: ${ctx.prefix}promote @persona`);
    await ctx.sock.groupParticipantsUpdate(ctx.jid, targets, 'promote');
    await ctx.reply('⬆️ Promoción solicitada.');
  }, { admin: true, group: true });
  register('demote', 'GROUP', 'Quita el rol de administrador.', async (ctx) => {
    assertAdmin(ctx);
    const targets = mentions(ctx.text);
    if (!targets.length && ctx.quotedParticipant) targets.push(ctx.quotedParticipant);
    if (!targets.length) throw new Error(`Uso: ${ctx.prefix}demote @persona`);
    await ctx.sock.groupParticipantsUpdate(ctx.jid, targets, 'demote');
    await ctx.reply('⬇️ Cambio de rol solicitado.');
  }, { admin: true, group: true });
  for (const command of ['tagall', 'hidetag']) {
    register(command, 'GROUP', command === 'tagall' ? 'Menciona a todos con una notificación visible.' : 'Menciona a todos sin mostrar la lista en el texto.', async (ctx) => {
      assertAdmin(ctx);
      const metadata = await ctx.sock.groupMetadata(ctx.jid);
      const targets = metadata.participants.map((participant) => participant.id);
      await ctx.sock.sendMessage(ctx.jid, {
        text: `${command === 'tagall' ? '📢 Atención' : '🔔'} ${ctx.text.trim() || ''}`.trim(),
        mentions: targets,
      }, { quoted: ctx.message });
    }, { admin: true, group: true });
  }
  register('groupinfo', 'GROUP', 'Muestra los datos principales del grupo.', async (ctx) => {
    assertGroup(ctx);
    const data = await ctx.sock.groupMetadata(ctx.jid);
    await ctx.reply(`👥 ${data.subject}\nID: ${data.id}\nParticipantes: ${data.participants.length}\nCreado: ${data.creation ? new Date(data.creation * 1000).toLocaleString('es') : 'No disponible'}\nDescripción: ${data.desc || 'Sin descripción'}`);
  }, { group: true });
  register('link', 'GROUP', 'Obtiene el enlace de invitación del grupo.', async (ctx) => {
    assertAdmin(ctx);
    const code = await ctx.sock.groupInviteCode(ctx.jid);
    await ctx.reply(`🔗 https://chat.whatsapp.com/${code}`);
  }, { admin: true, group: true });
  register('resetlink', 'GROUP', 'Revoca y renueva el enlace de invitación.', async (ctx) => {
    assertAdmin(ctx);
    const code = await ctx.sock.groupRevokeInvite(ctx.jid);
    await ctx.reply(`🔄 Enlace renovado: https://chat.whatsapp.com/${code}`);
  }, { admin: true, group: true });
  register('mute', 'GROUP', 'Restringe el envío de mensajes a administradores.', async (ctx) => {
    assertAdmin(ctx);
    await ctx.sock.groupSettingUpdate(ctx.jid, 'announcement');
    await ctx.reply('🔇 Solo administradores pueden enviar mensajes.');
  }, { admin: true, group: true });
  register('unmute', 'GROUP', 'Permite que todos los participantes envíen mensajes.', async (ctx) => {
    assertAdmin(ctx);
    await ctx.sock.groupSettingUpdate(ctx.jid, 'not_announcement');
    await ctx.reply('🔊 Todos pueden enviar mensajes.');
  }, { admin: true, group: true });
}

export { assertAdmin, assertGroup, numberJid };
