import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { assertPublicUrl, isSafePublicUrl, safeFileName } from '../lib/security.js';
import { ensureTemp, requireText, runFile, tempDir } from './helpers.js';

const trustedHosts = {
  youtube: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
  instagram: ['instagram.com'],
  facebook: ['facebook.com', 'fb.watch'],
  tiktok: ['tiktok.com'],
  twitter: ['x.com', 'twitter.com'],
  mediafire: ['mediafire.com'],
};

async function assertSupportedUrl(input, service) {
  let url;
  try { url = new URL(input); } catch { throw new Error('Indica un enlace válido del contenido que tienes permiso para guardar.'); }
  const allowed = trustedHosts[service] || [];
  if (!isSafePublicUrl(input) || !allowed.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) {
    throw new Error(`El enlace debe pertenecer a un dominio público compatible de ${service}.`);
  }
  await assertPublicUrl(input);
  return url.href;
}

async function retrieve(ctx, target, type) {
  await ensureTemp();
  const id = randomUUID();
  const output = path.join(tempDir, `${id}.%(ext)s`);
  const args = [
    '--no-playlist', '--no-warnings', '--no-progress',
    '--max-filesize', String(config.maxDownloadBytes),
    '--output', output,
    '--print', 'after_move:filepath',
  ];
  if (type === 'audio') args.push('-f', 'bestaudio/best', '--extract-audio', '--audio-format', 'mp3');
  else args.push('-f', 'best[ext=mp4][height<=720]/best[height<=720]');
  args.push(target);
  let file;
  try {
    const { stdout } = await runFile(process.env.YT_DLP_PATH || 'yt-dlp', args, { timeout: 150_000 });
    file = stdout.trim().split('\n').at(-1)?.trim();
    if (!file || !file.startsWith(tempDir)) {
      const matches = (await readdir(tempDir)).filter((name) => name.startsWith(id));
      if (!matches.length) throw new Error('yt-dlp no produjo un archivo descargado.');
      file = path.join(tempDir, matches[0]);
    }
    const info = await stat(file);
    if (info.size > config.maxDownloadBytes) throw new Error('El archivo excede el límite configurado.');
    const buffer = await readFile(file);
    const ext = path.extname(file).toLowerCase();
    const title = safeFileName(path.basename(file, ext));
    if (type === 'audio') {
      await ctx.reply(`🎵 ${title}`);
      await ctx.sock.sendMessage(ctx.jid, { audio: buffer, mimetype: 'audio/mpeg', fileName: `${title}.mp3`, ptt: false, caption: `${config.name}\n🎵 ${title}` }, { quoted: ctx.message });
    } else {
      await ctx.sock.sendMessage(ctx.jid, { video: buffer, mimetype: 'video/mp4', fileName: `${title}${ext || '.mp4'}`, caption: `${config.name}\n🎬 ${title}` }, { quoted: ctx.message });
    }
  } finally {
    for (const name of (await readdir(tempDir)).filter((candidate) => candidate.startsWith(id))) {
      const { cleanup } = await import('./helpers.js');
      await cleanup(path.join(tempDir, name));
    }
  }
}

export function registerDownloads(register) {
  register('play', 'DOWNLOADS', 'Busca y envía audio desde YouTube; requiere yt-dlp y ffmpeg.', (ctx) =>
    retrieve(ctx, `ytsearch1:${requireText(ctx, '<canción>')}`, 'audio'));
  register('play2', 'DOWNLOADS', 'Busca y envía video desde YouTube; requiere yt-dlp.', (ctx) =>
    retrieve(ctx, `ytsearch1:${requireText(ctx, '<video>')}`, 'video'));
  register('ytmp3', 'DOWNLOADS', 'Envía audio de un enlace de YouTube permitido.', async (ctx) =>
    retrieve(ctx, await assertSupportedUrl(requireText(ctx, '<URL de YouTube>'), 'youtube'), 'audio'));
  register('ytmp4', 'DOWNLOADS', 'Envía video de un enlace de YouTube permitido.', async (ctx) =>
    retrieve(ctx, await assertSupportedUrl(requireText(ctx, '<URL de YouTube>'), 'youtube'), 'video'));
  for (const [command, label] of [['instagram', 'instagram'], ['facebook', 'facebook'], ['tiktok', 'tiktok'], ['twitter', 'twitter'], ['mediafire', 'mediafire']]) {
    register(command, 'DOWNLOADS', `Descarga contenido público de ${label} mediante yt-dlp.`, async (ctx) =>
      retrieve(ctx, await assertSupportedUrl(requireText(ctx, '<URL pública>'), label), 'video'));
  }
  register('apk', 'DOWNLOADS', 'Envía un APK desde una URL HTTPS pública de descarga directa.', async (ctx) => {
    const input = requireText(ctx, '<URL directa del APK>');
    if (!input.startsWith('https:')) throw new Error('Solo se aceptan URLs HTTPS públicas.');
    await assertPublicUrl(input);
    const { request } = await import('../lib/http.js');
    const response = await request(input, { redirect: 'error', timeoutMs: 30_000 });
    const type = response.headers.get('content-type') || '';
    const length = Number(response.headers.get('content-length') || 0);
    if (length > config.maxDownloadBytes) throw new Error('El archivo excede el límite de descarga.');
    if (!/application\/(vnd\.android\.package-archive|octet-stream)|application\/zip/i.test(type)) {
      throw new Error(`El proveedor no identificó un archivo APK (${type || 'tipo desconocido'}).`);
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > config.maxDownloadBytes) throw new Error('El archivo excede el límite de descarga.');
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);
    if (buffer.length < 2 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new Error('El archivo recibido no tiene la firma ZIP requerida de un APK.');
    }
    const apkName = safeFileName(new URL(input).pathname.split('/').at(-1), 'app');
    await ctx.sock.sendMessage(ctx.jid, {
      document: buffer, mimetype: 'application/vnd.android.package-archive',
      fileName: apkName.toLowerCase().endsWith('.apk') ? apkName : `${apkName}.apk`,
      caption: `${config.name}\n📦 APK recibido desde la URL indicada.`,
    }, { quoted: ctx.message });
  });
}
