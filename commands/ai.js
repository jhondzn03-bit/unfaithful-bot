import { config } from '../config.js';
import { getJson, request } from '../lib/http.js';
import { requireText } from './helpers.js';

async function openAi(messages) {
  if (!config.openAiKey) throw new Error('Esta función requiere OPENAI_API_KEY configurada en .env.');
  const response = await request('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${config.openAiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: config.openAiModel, messages, max_tokens: 700 }),
    timeoutMs: 35_000,
  });
  const data = await response.json();
  const answer = data.choices?.[0]?.message?.content?.trim();
  if (!answer) throw new Error(data.error?.message || 'El proveedor no devolvió una respuesta.');
  return answer.slice(0, 3500);
}

export function registerAi(register) {
  const chat = async (ctx) => ctx.reply(`🤖 ${await openAi([{ role: 'user', content: requireText(ctx, '<pregunta>') }])}`);
  register('ai', 'IA', 'Responde con el modelo configurado en OpenAI.', chat);
  register('chatgpt', 'IA', 'Conversa con OpenAI usando la clave configurada.', chat);
  register('imagine', 'IA', 'Genera una imagen con OpenAI Images.', async (ctx) => {
    const prompt = requireText(ctx, '<descripción>');
    if (!config.openAiKey) throw new Error('Esta función requiere OPENAI_API_KEY configurada en .env.');
    const response = await request('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { authorization: `Bearer ${config.openAiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-image-1', prompt, size: '1024x1024' }),
      timeoutMs: 60_000,
    });
    const data = await response.json();
    const image = data.data?.[0]?.b64_json;
    if (!image) throw new Error(data.error?.message || 'El proveedor no generó la imagen.');
    await ctx.sock.sendMessage(ctx.jid, { image: Buffer.from(image, 'base64'), caption: `${config.name}\n🎨 ${prompt.slice(0, 500)}` }, { quoted: ctx.message });
  });
  register('translate', 'IA', 'Traduce texto con MyMemory (uso público sujeto a sus límites).', async (ctx) => {
    const match = requireText(ctx, '<idioma origen-destino> <texto>').match(/^([a-z]{2,3})-([a-z]{2,3})\s+([\s\S]+)/i);
    if (!match) throw new Error(`Uso: ${ctx.prefix}translate es-en Hola`);
    const params = new URLSearchParams({ q: match[3].slice(0, 4000), langpair: `${match[1]}|${match[2]}` });
    const data = await getJson(`https://api.mymemory.translated.net/get?${params}`);
    const translated = data.responseData?.translatedText;
    if (!translated || data.responseStatus !== 200) throw new Error(data.responseDetails || 'El proveedor no pudo traducir el texto.');
    await ctx.reply(`🌐 ${translated}`);
  });
  register('summarize', 'IA', 'Resume texto localmente sin enviar datos a un proveedor.', (ctx) => {
    const text = requireText(ctx, '<texto>');
    const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
    if (sentences.length <= 2) return ctx.reply(`📝 ${text}`);
    const summary = [sentences[0], sentences[Math.floor(sentences.length / 2)], sentences.at(-1)].join(' ').trim();
    return ctx.reply(`📝 Resumen\n${summary}`);
  });
}
