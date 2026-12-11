import { randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { cleanup, ensureTemp, getMedia, requireText, runFile, tempDir } from './helpers.js';

async function asSticker(ctx, buffer, mimetype) {
  await ensureTemp();
  const id = randomUUID();
  const input = path.join(tempDir, `${id}.input`);
  const output = path.join(tempDir, `${id}.webp`);
  await (await import('node:fs/promises')).writeFile(input, buffer);
  const video = mimetype.startsWith('video/');
  const filter = 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba';
  try {
    const encode = (fallback = false) => runFile(process.env.FFMPEG_PATH || 'ffmpeg', [
      '-loglevel', 'error', '-y', '-i', input,
      ...(video ? [
        '-t', fallback ? '4' : '7',
        '-vf', `${fallback ? 'fps=10,' : 'fps=15,'}${fallback ? 'scale=320:320' : 'scale=512:512'}:force_original_aspect_ratio=decrease,pad=${fallback ? '320:320' : '512:512'}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba`,
        '-an', '-vsync', '0', '-c:v', 'libwebp_anim', '-loop', '0',
      ] : [
        '-frames:v', '1',
        '-vf', fallback ? 'scale=384:384:force_original_aspect_ratio=decrease,pad=384:384:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba' : filter,
        '-c:v', 'libwebp',
      ]),
      '-q:v', fallback ? '45' : '72', output,
    ], { timeout: 45_000 });
    await encode();
    const limit = video ? 500 * 1024 : 100 * 1024;
    if ((await stat(output)).size > limit) await encode(true);
    if ((await stat(output)).size > limit) throw new Error('El sticker resultante supera el límite de tamaño de WhatsApp.');
    const image = await readFile(output);
    await ctx.sock.sendMessage(ctx.jid, { sticker: image, mimetype: 'image/webp' }, { quoted: ctx.message });
  } finally {
    await cleanup(input);
    await cleanup(output);
  }
  await ctx.reply('✅ Sticker creado.');
}

export function registerStickers(register) {
  register('sticker', 'STICKERS', 'Convierte una imagen o video corto en sticker.', async (ctx) => {
    const media = await getMedia(ctx);
    if (!media || !/^(image|video)\//.test(media.mimetype)) throw new Error('Adjunta o responde a una imagen o video.');
    await asSticker(ctx, media.buffer, media.mimetype);
  });
  register('toimg', 'STICKERS', 'Convierte un sticker WebP a PNG.', async (ctx) => {
    const media = await getMedia(ctx);
    if (!media) throw new Error('Responde a un sticker.');
    await ensureTemp();
    const id = randomUUID();
    const input = path.join(tempDir, `${id}.webp`);
    const output = path.join(tempDir, `${id}.png`);
    try {
      await (await import('node:fs/promises')).writeFile(input, media.buffer);
      await runFile(process.env.FFMPEG_PATH || 'ffmpeg', ['-loglevel', 'error', '-y', '-i', input, '-frames:v', '1', output]);
      await ctx.sock.sendMessage(ctx.jid, { image: await readFile(output), caption: `${config.name}\n🖼️ Sticker convertido a PNG.` }, { quoted: ctx.message });
    } finally {
      await cleanup(input);
      await cleanup(output);
    }
  });
  register('togif', 'STICKERS', 'Convierte un video corto o sticker animado a GIF.', async (ctx) => {
    const media = await getMedia(ctx);
    if (!media) throw new Error('Adjunta o responde a un video o sticker animado.');
    await ensureTemp();
    const input = `${tempDir}/${randomUUID()}.input`;
    const output = `${tempDir}/${randomUUID()}.gif`;
    try {
      const { writeFile } = await import('node:fs/promises');
      await writeFile(input, media.buffer);
      await runFile(process.env.FFMPEG_PATH || 'ffmpeg', ['-y', '-i', input, '-t', '8', '-vf', 'fps=12,scale=480:-1:flags=lanczos', output], { timeout: 45_000 });
      await ctx.sock.sendMessage(ctx.jid, { video: await readFile(output), gifPlayback: true, caption: `${config.name}\n🎞️ GIF` }, { quoted: ctx.message });
    } finally {
      const { cleanup } = await import('./helpers.js');
      await cleanup(input);
      await cleanup(output);
    }
  });
  for (const command of ['take', 'steal']) {
    register(command, 'STICKERS', 'Crea una copia del medio citado como sticker.', async (ctx) => {
      const media = await getMedia(ctx);
      if (!media) throw new Error('Adjunta o responde a una imagen o sticker.');
      await asSticker(ctx, media.buffer, media.mimetype);
    });
  }
  register('emojimix', 'STICKERS', 'Crea un sticker visual con dos emojis.', async (ctx) => {
    const emojis = [...requireText(ctx, '<emoji> <emoji>').matchAll(/\p{Extended_Pictographic}/gu)].map((match) => match[0]);
    if (emojis.length < 2) throw new Error(`Uso: ${ctx.prefix}emojimix 😎 🔥`);
    const { renderTextImage } = await import('./helpers.js');
    const rendered = await renderTextImage({ text: `${emojis[0]}       ${emojis[1]}`, background: '0xffffff', width: 512, height: 512, fontSize: 120 });
    try { await asSticker(ctx, rendered.buffer, 'image/png'); } finally { await cleanup(rendered.file); }
  });
  register('brat', 'STICKERS', 'Crea un sticker tipográfico con tu texto.', async (ctx) => {
    const text = requireText(ctx, '<texto>').slice(0, 100);
    const { renderTextImage } = await import('./helpers.js');
    const lines = text.match(/.{1,14}(?:\s|$)/g)?.slice(0, 5).map((line) => line.trim()) || [text];
    const rendered = await renderTextImage({ text: lines.join('\n'), background: '0x8ace00', color: 'black', width: 512, height: 512, fontSize: 54 });
    try { await asSticker(ctx, rendered.buffer, 'image/png'); } finally { await cleanup(rendered.file); }
  });
}
