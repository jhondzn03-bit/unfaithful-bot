import { config } from '../config.js';
import { getJson } from '../lib/http.js';
import { requireText } from './helpers.js';

const encode = (value) => encodeURIComponent(value);
const trimText = (value, limit = 700) => String(value || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, limit);

async function serpSearch(query, type = 'search') {
  if (!config.serpApiKey) throw new Error('Esta búsqueda requiere SERPAPI_API_KEY. Configúrala en .env; no se usa una clave simulada.');
  const data = await getJson(`https://serpapi.com/search.json?engine=${type}&q=${encode(query)}&api_key=${encode(config.serpApiKey)}`);
  const list = data.organic_results || data.images_results || data.pinterest_results || [];
  if (!list.length) throw new Error('El proveedor no encontró resultados.');
  return list.slice(0, 5).map((item, index) =>
    `${index + 1}. ${trimText(item.title || item.link || item.original, 140)}\n${item.link || item.original || ''}`).join('\n\n');
}

export function registerSearch(register) {
  register('google', 'SEARCH', 'Busca páginas web con SerpApi.', async (ctx) =>
    ctx.reply(`🔎 Resultados\n${await serpSearch(requireText(ctx, '<búsqueda>'))}`));
  register('pinterest', 'SEARCH', 'Busca pines públicos con SerpApi.', async (ctx) =>
    ctx.reply(`📌 Pinterest\n${await serpSearch(requireText(ctx, '<búsqueda>'), 'pinterest')}`));
  register('image', 'SEARCH', 'Busca imágenes públicas con SerpApi.', async (ctx) =>
    ctx.reply(`🖼️ Imágenes\n${await serpSearch(requireText(ctx, '<búsqueda>'), 'google_images')}`));
  register('wikipedia', 'SEARCH', 'Consulta el resumen de Wikipedia.', async (ctx) => {
    const query = requireText(ctx, '<tema>');
    const data = await getJson(`https://es.wikipedia.org/api/rest_v1/page/summary/${encode(query)}`);
    if (!data.extract) throw new Error('Wikipedia no encontró un resumen para ese tema.');
    await ctx.reply(`📖 ${data.title}\n${trimText(data.extract, 2500)}${data.content_urls?.desktop?.page ? `\n\n${data.content_urls.desktop.page}` : ''}`);
  });
  register('lyrics', 'SEARCH', 'Busca letra por artista y canción.', async (ctx) => {
    const [artist, ...title] = requireText(ctx, '<artista> - <canción>').split(/\s+-\s+/);
    if (!artist || !title.length) throw new Error(`Uso: ${ctx.prefix}lyrics <artista> - <canción>`);
    const data = await getJson(`https://api.lyrics.ovh/v1/${encode(artist)}/${encode(title.join(' - '))}`);
    if (!data.lyrics) throw new Error('No se encontró la letra.');
    await ctx.reply(`🎵 ${artist} — ${title.join(' - ')}\n\n${data.lyrics.slice(0, 3500)}`);
  });
  register('weather', 'SEARCH', 'Consulta el clima actual con Open-Meteo.', async (ctx) => {
    const place = requireText(ctx, '<ciudad>');
    const geo = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encode(place)}&count=1&language=es&format=json`);
    const location = geo.results?.[0];
    if (!location) throw new Error('No se encontró esa ciudad.');
    const weather = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&timezone=auto`);
    const current = weather.current;
    if (!current) throw new Error('El proveedor no devolvió datos meteorológicos.');
    await ctx.reply(`🌦️ ${location.name}, ${location.country}\nTemperatura: ${current.temperature_2m}°C (sensación ${current.apparent_temperature}°C)\nHumedad: ${current.relative_humidity_2m}% · Viento: ${current.wind_speed_10m} km/h\nActualizado: ${current.time}`);
  });
}
