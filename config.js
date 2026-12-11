import 'dotenv/config';
import { fileURLToPath } from 'node:url';

const number = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const config = Object.freeze({
  name: 'UNFAITHFUL BOT 🥀',
  owner: (process.env.OWNER_NUMBER || '50375638328').replace(/\D/g, ''),
  pairingNumber: (process.env.PAIRING_NUMBER || '50369635962').replace(/\D/g, ''),
  prefixes: (process.env.PREFIXES || './')
    .split(',')
    .map((prefix) => prefix.trim())
    .filter(Boolean),
  timezone: process.env.TIMEZONE || 'America/El_Salvador',
  maxDownloadBytes: number(process.env.MAX_DOWNLOAD_MB, 40) * 1024 * 1024,
  maxRequestsPerMinute: number(process.env.MAX_REQUESTS_PER_MINUTE, 12),
  requestTimeoutMs: 12_000,
  openAiKey: process.env.OPENAI_API_KEY || '',
  openAiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  serpApiKey: process.env.SERPAPI_API_KEY || '',
  removeBgKey: process.env.REMOVEBG_API_KEY || '',
  root: fileURLToPath(new URL('.', import.meta.url)),
});
