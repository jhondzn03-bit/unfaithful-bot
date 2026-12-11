import { config } from '../config.js';
import { getJson, request } from '../lib/http.js';

const checks = [
  ['Open-Meteo', async () => {
    const data = await getJson('https://geocoding-api.open-meteo.com/v1/search?name=San%20Salvador&count=1&language=es&format=json');
    if (!data.results?.length) throw new Error('La geocodificación no devolvió resultados de prueba.');
  }],
  ['Wikipedia ES', async () => {
    const data = await getJson('https://es.wikipedia.org/api/rest_v1/page/summary/WhatsApp');
    if (!data.extract) throw new Error('El resumen no contiene extracto.');
  }],
  ['lyrics.ovh', async () => {
    const data = await getJson('https://api.lyrics.ovh/v1/Adele/Hello');
    if (!data.lyrics) throw new Error('La respuesta no contiene letra.');
  }],
  ['MyMemory', async () => {
    const data = await getJson('https://api.mymemory.translated.net/get?q=hello&langpair=en%7Ces');
    if (data.responseStatus !== 200 || !data.responseData?.translatedText) throw new Error('La traducción de prueba falló.');
  }],
  ['is.gd', async () => {
    const response = await request('https://is.gd/create.php?format=simple&url=https%3A%2F%2Fexample.com');
    const result = await response.text();
    if (!/^https:\/\/is\.gd\/[\w-]+$/.test(result.trim())) throw new Error('No devolvió una URL corta válida.');
  }],
];

if (config.serpApiKey) {
  checks.push(['SerpApi', async () => {
    const data = await getJson(`https://serpapi.com/search.json?engine=google&q=weather&api_key=${encodeURIComponent(config.serpApiKey)}`);
    if (data.error) throw new Error(data.error);
  }]);
}
if (config.openAiKey) {
  checks.push(['OpenAI', async () => {
    const response = await request('https://api.openai.com/v1/models', { headers: { authorization: `Bearer ${config.openAiKey}` } });
    const data = await response.json();
    if (!Array.isArray(data.data)) throw new Error('La API no devolvió la lista de modelos.');
  }]);
}

let failures = 0;
for (const [name, check] of checks) {
  try {
    await check();
    console.log(`OK ${name}`);
  } catch (error) {
    failures++;
    console.error(`FAIL ${name}: ${error.message}`);
  }
}
if (failures) process.exitCode = 1;
