import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { groupStoreName, readStore, userStoreName, writeStore } from '../lib/database.js';
import { parseArithmetic, safeFileName } from '../lib/security.js';

const execFileAsync = promisify(execFile);
export const tempDir = path.join(config.root, 'temp');

export async function ensureTemp() {
  await mkdir(tempDir, { recursive: true, mode: 0o700 });
}

export async function runFile(binary, args, options = {}) {
  try {
    return await execFileAsync(binary, args, {
      timeout: options.timeout ?? 90_000,
      maxBuffer: options.maxBuffer ?? 2 * 1024 * 1024,
      encoding: options.encoding ?? 'utf8',
      windowsHide: true,
    });
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`No está instalado el programa requerido: ${binary}.`);
    if (error.killed) throw new Error('El proceso excedió el tiempo máximo.');
    throw new Error((error.stderr || error.message || 'El proceso falló.').trim().slice(0, 500));
  }
}

export async function renderTextImage({ text, background = '0x17131f', color = 'white', width = 1000, height = 600, fontSize = 48 }) {
  if (!/^0x[0-9a-f]{6}$/i.test(background)) throw new Error('Color de imagen no válido.');
  await ensureTemp();
  const id = randomUUID();
  const textFile = path.join(tempDir, `${id}.txt`);
  const output = path.join(tempDir, `${id}.png`);
  const escapedFont = process.env.FONT_PATH?.replaceAll('\\', '\\\\').replaceAll(':', '\\:').replaceAll("'", "\\'");
  const font = escapedFont ? `:fontfile='${escapedFont}'` : '';
  try {
    await writeFile(textFile, text.slice(0, 1000), { mode: 0o600 });
    await runFile(process.env.FFMPEG_PATH || 'ffmpeg', [
      '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${background}:s=${width}x${height}:d=1`,
      '-vf', `drawtext=textfile=${textFile}${font}:expansion=none:fontcolor=${color}:fontsize=${fontSize}:x=(w-text_w)/2:y=(h-text_h)/2:line_spacing=12`,
      '-frames:v', '1', output,
    ], { timeout: 30_000 });
    return { buffer: await readFile(output), file: output };
  } catch (error) {
    await cleanup(textFile);
    await cleanup(output);
    throw error;
  } finally {
    await cleanup(textFile);
  }
}

export async function cleanup(file) {
  if (file) await rm(file, { force: true });
}

export function sanitizeText(value, maxLength = 4000) {
  return String(value || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, maxLength);
}

export function formatDuration(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return [days && `${days}d`, hours && `${hours}h`, minutes && `${minutes}m`, `${secs}s`].filter(Boolean).join(' ');
}

export function getQuotedContent(ctx) {
  const quoted = ctx.message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  if (!quoted) return null;
  return quoted.ephemeralMessage?.message || quoted.viewOnceMessage?.message || quoted;
}

export async function getMedia(ctx) {
  const quoted = getQuotedContent(ctx);
  const context = ctx.message.message?.extendedTextMessage?.contextInfo || {};
  const source = quoted ? {
    ...ctx.message,
    key: { ...ctx.message.key, id: context.stanzaId, participant: context.participant, fromMe: context.participant === ctx.sock.user?.id },
    message: quoted,
  } : ctx.message;
  const content = source.message || {};
  const image = content.imageMessage;
  const video = content.videoMessage;
  const sticker = content.stickerMessage;
  const audio = content.audioMessage;
  const document = content.documentMessage;
  if (!image && !video && !sticker && !audio && !document) return null;
  const size = Number(image?.fileLength || video?.fileLength || sticker?.fileLength || audio?.fileLength || document?.fileLength || 0);
  if (size > config.maxDownloadBytes) throw new Error('El archivo adjunto excede el límite configurado.');
  const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
  const buffer = await downloadMediaMessage(source, 'buffer', {}, { logger: ctx.logger });
  const mimetype = image?.mimetype || video?.mimetype || sticker?.mimetype || audio?.mimetype || document?.mimetype || 'application/octet-stream';
  return { buffer, mimetype, fileName: document?.fileName || 'media' };
}

export function groupFallback() {
  return {
    prefix: null,
    antiLink: false,
    antiBot: false,
    welcome: false,
    goodbye: false,
    muted: false,
    warnings: {},
  };
}

export async function groupSettings(jid) {
  return readStore(groupStoreName(jid), groupFallback());
}

export async function setGroupSettings(jid, update) {
  const settings = await groupSettings(jid);
  Object.assign(settings, update);
  await writeStore(groupStoreName(jid), settings);
  return settings;
}

export async function userData(jid) {
  return readStore(userStoreName(jid), { balance: 0, inventory: [], lastDaily: 0, lastWeekly: 0, lastWork: 0 });
}

export async function setUserData(jid, data) {
  await writeStore(userStoreName(jid), data);
}

export function mentions(text) {
  return [...text.matchAll(/@(\d{5,16})/g)].map((match) => `${match[1]}@s.whatsapp.net`);
}

export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function requireText(ctx, usage) {
  if (!ctx.text.trim()) throw new Error(`Uso: ${ctx.prefix}${ctx.command} ${usage}`);
  return sanitizeText(ctx.text.trim());
}

export function safeName(value) {
  return safeFileName(value);
}

export { parseArithmetic };
