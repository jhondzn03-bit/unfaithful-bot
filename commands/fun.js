import { cleanup, randomInt, renderTextImage, requireText } from './helpers.js';

const triviaPending = new Map();
const jokes = [
  '¿Qué hace una abeja en el gimnasio? ¡Zum-ba!',
  '¿Cuál es el colmo de un jardinero? Que siempre lo dejen plantado.',
  '—¿Nivel de inglés? —Alto. —Traduzca “mirar”. —Look. —Úselo en una frase. —Luke, yo soy tu padre.',
];
const riddles = [
  ['Tiene agujas y no cose, tiene números y no sabe contar.', 'El reloj'],
  ['Cuanto más le quitas, más grande se hace.', 'Un agujero'],
  ['Oro parece, plata no es. ¿Qué es?', 'El plátano'],
];

export function registerFun(register) {
  register('meme', 'FUN', 'Genera una tarjeta de meme con texto.', async (ctx) => {
    const text = requireText(ctx, '<texto>');
    const lines = text.match(/.{1,28}(?:\s|$)/g)?.slice(0, 8).map((line) => line.trim()) || [text];
    const image = await renderTextImage({ text: `UNFAITHFUL BOT\n\n${lines.join('\n')}`, background: '0x302336', color: 'white', width: 1000, height: 600, fontSize: 44 });
    try {
      await ctx.sock.sendMessage(ctx.jid, { image: image.buffer, caption: `UNFAITHFUL BOT 🥀\n😂 ${text.slice(0, 400)}` }, { quoted: ctx.message });
    } finally { await cleanup(image.file); }
  });
  register('joke', 'FUN', 'Cuenta un chiste.', (ctx) => ctx.reply(`😄 ${jokes[randomInt(0, jokes.length - 1)]}`));
  register('ship', 'FUN', 'Calcula una compatibilidad divertida.', (ctx) => {
    const names = requireText(ctx, '<nombre> y <nombre>').split(/\s+(?:y|&)\s+/i);
    if (names.length < 2) throw new Error(`Uso: ${ctx.prefix}ship nombre y nombre`);
    const score = (([...names[0], ...names[1]].reduce((n, c) => n + c.charCodeAt(0), 0) * 31) % 101);
    ctx.reply(`💞 ${names[0]} + ${names[1]}: ${score}%`);
  });
  register('rate', 'FUN', 'Da una puntuación aleatoria al texto.', (ctx) =>
    ctx.reply(`📊 ${requireText(ctx, '<algo>')}: ${randomInt(0, 100)}%`));
  register('character', 'FUN', 'Asigna un personaje al azar.', (ctx) => {
    const characters = ['Shrek', 'Wednesday Addams', 'Spider-Man', 'Luffy', 'Hermione Granger', 'Darth Vader'];
    ctx.reply(`🎭 ${requireText(ctx, '<nombre>')} sería ${characters[randomInt(0, characters.length - 1)]}.`);
  });
  register('dice', 'FUN', 'Lanza uno o más dados (máximo 10).', (ctx) => {
    const count = Number(ctx.text.trim() || 1);
    if (!Number.isInteger(count) || count < 1 || count > 10) throw new Error(`Uso: ${ctx.prefix}dice [1-10]`);
    const values = Array.from({ length: count }, () => randomInt(1, 6));
    ctx.reply(`🎲 ${values.join(' · ')}${count > 1 ? `\nTotal: ${values.reduce((a, b) => a + b, 0)}` : ''}`);
  });
  register('trivia', 'FUN', 'Propone una pregunta de cultura general.', (ctx) => {
    const key = `${ctx.jid}:${ctx.sender}`;
    if (triviaPending.has(key) && ctx.text.trim()) {
      const answer = triviaPending.get(key);
      triviaPending.delete(key);
      return ctx.reply(ctx.text.trim().toLocaleLowerCase('es') === answer.toLocaleLowerCase('es')
        ? '✅ ¡Correcto!'
        : `❌ La respuesta era: ${answer}`);
    }
    const entries = [
      ['¿Cuál es el planeta más grande del sistema solar?', 'Júpiter'],
      ['¿Cuántos lados tiene un hexágono?', 'Seis'],
      ['¿Cuál es la capital de Japón?', 'Tokio'],
    ];
    const [question, answer] = entries[randomInt(0, entries.length - 1)];
    triviaPending.set(key, answer);
    ctx.reply(`🧠 ${question}\nResponde con ${ctx.prefix}trivia <respuesta>.`);
  });
}

export { riddles };
