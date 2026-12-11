import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { config } from '../config.js';
import { request } from '../lib/http.js';
import { assertPublicUrl } from '../lib/security.js';
import { cleanup, ensureTemp, getMedia, parseArithmetic, requireText, runFile, tempDir } from './helpers.js';

export function registerTools(register) {
  register('calculator', 'TOOLS', 'Calcula expresiones aritméticas sin ejecutar código.', (ctx) =>
    ctx.reply(`🧮 ${parseArithmetic(requireText(ctx, '<expresión>'))}`));
  register('qr', 'TOOLS', 'Crea un código QR de texto o enlace.', async (ctx) => {
    const text = requireText(ctx, '<texto o URL>');
    const { default: QRCode } = await import('qrcode');
    const image = await QRCode.toBuffer(text, { type: 'png', width: 640, margin: 2 });
    await ctx.sock.sendMessage(ctx.jid, { image, caption: `${config.name}\n🔳 Código QR` }, { quoted: ctx.message });
  });
  register('readqr', 'TOOLS', 'Lee un QR de una imagen adjunta o citada.', async (ctx) => {
    const media = await getMedia(ctx);
    if (!media || !media.mimetype.startsWith('image/')) throw new Error('Adjunta o responde a una imagen que contenga un QR.');
    const jsQR = (await import('jsqr')).default;
    await ensureTemp();
    const input = `${tempDir}/${Date.now()}-${Math.random().toString(16).slice(2)}.image`;
    const output = `${input}.rgba`;
    let result;
    try {
      await (await import('node:fs/promises')).writeFile(input, media.buffer);
      await runFile(process.env.FFMPEG_PATH || 'ffmpeg', [
        '-loglevel', 'error', '-y', '-i', input, '-frames:v', '1',
        '-vf', 'scale=640:640:force_original_aspect_ratio=decrease,pad=640:640:(ow-iw)/2:(oh-ih)/2,format=rgba',
        '-f', 'rawvideo', '-pix_fmt', 'rgba', output,
      ], { timeout: 30_000 });
      result = jsQR(new Uint8ClampedArray(await readFile(output)), 640, 640);
    } finally {
      await cleanup(input);
      await cleanup(output);
    }
    if (!result) throw new Error('No se encontró un código QR legible.');
    await ctx.reply(`🔳 ${result.data}`);
  });
  register('shorturl', 'TOOLS', 'Acorta una URL con is.gd.', async (ctx) => {
    const url = requireText(ctx, '<URL>');
    await assertPublicUrl(url);
    const response = await request(`https://is.gd/create.php?format=simple&url=${encodeURIComponent(url)}`);
    const short = (await response.text()).trim();
    if (!/^https:\/\/is\.gd\/[\w-]+$/.test(short)) throw new Error('El proveedor no devolvió una URL corta válida.');
    await ctx.reply(`🔗 ${short}`);
  });
  register('ssweb', 'TOOLS', 'Toma una captura local de una página pública (requiere Chromium).', async (ctx) => {
    const url = requireText(ctx, '<URL>');
    await assertPublicUrl(url);
    await ensureTemp();
    const file = `${tempDir}/screenshot-${randomUUID()}.png`;
    try {
      await runFile(process.env.CHROMIUM_PATH || 'chromium', [
        '--headless', '--disable-gpu', '--disable-extensions', '--disable-background-networking',
        '--incognito', '--no-first-run', '--hide-scrollbars',
        '--window-size=1280,900', `--screenshot=${file}`, url,
      ], { timeout: 45_000 });
      await ctx.sock.sendMessage(ctx.jid, { image: await readFile(file), caption: `${config.name}\n📸 ${url}` }, { quoted: ctx.message });
    } finally { await cleanup(file); }
  });
  register('removebg', 'TOOLS', 'Quita el fondo con remove.bg (requiere REMOVEBG_API_KEY).', async (ctx) => {
    const media = await getMedia(ctx);
    if (!media || !media.mimetype.startsWith('image/')) throw new Error('Adjunta o responde a una imagen.');
    if (!config.removeBgKey) throw new Error('Esta función requiere REMOVEBG_API_KEY configurada en .env.');
    const form = new FormData();
    form.append('image_file', new Blob([media.buffer], { type: media.mimetype }), 'image');
    form.append('size', 'auto');
    const response = await request('https://api.remove.bg/v1.0/removebg', {
      method: 'POST',
      headers: { 'X-Api-Key': config.removeBgKey },
      body: form,
      timeoutMs: 40_000,
    });
    const image = Buffer.from(await response.arrayBuffer());
    await ctx.sock.sendMessage(ctx.jid, { image, caption: `${config.name}\n🪄 Fondo eliminado` }, { quoted: ctx.message });
  });
}
