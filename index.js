import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import makeWASocket, { DisconnectReason, useMultiFileAuthState } from '@whiskeysockets/baileys';
import pino from 'pino';
import { config } from './config.js';
import { readStore } from './lib/database.js';
import { handleMessage, persistKnownChats } from './handlers/messages.js';
import { handleGroupEvent } from './commands/admin.js';
import { commandRegistry } from './commands/index.js';

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });
const sessionDir = path.join(config.root, 'sessions');
const knownChats = new Set();
let activeSocket = null;
let bootPromise = null;
let reconnectTimer = null;
let stopped = false;

async function startSocket() {
  if (stopped || activeSocket || bootPromise) return;
  bootPromise = (async () => {
    await mkdir(sessionDir, { recursive: true, mode: 0o700 });
    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const sock = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      logger,
      browser: [config.name, 'Chrome', '1.0.0'],
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
    });
    activeSocket = sock;
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const message of messages) {
        try {
          await handleMessage(sock, message, logger, knownChats);
        } catch (error) {
          logger.error({ error: error.message }, 'Error procesando mensaje entrante');
        }
      }
    });
    sock.ev.on('group-participants.update', async (event) => {
      try {
        await handleGroupEvent(sock, event);
      } catch (error) {
        logger.error({ jid: event.id, error: error.message }, 'Error procesando evento de grupo');
      }
    });
    sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
      if (connection === 'open') {
        logger.info({ user: sock.user?.id, commandCount: commandRegistry.size }, `${config.name} conectado`);
        return;
      }
      if (connection !== 'close') return;
      activeSocket = null;
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        logger.error('La sesión fue cerrada por WhatsApp. No se borraron las credenciales; revisa sessions/ antes de volver a vincular.');
        return;
      }
      if (!stopped && !reconnectTimer) {
        logger.warn({ code }, 'Conexión cerrada; reintentando en 5 segundos');
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          startSocket().catch((error) => logger.error({ error: error.message }, 'No se pudo reconectar'));
        }, 5000);
      }
    });
    if (!state.creds.registered) {
      if (!config.pairingNumber) throw new Error('Configura PAIRING_NUMBER en .env con el número en formato internacional.');
      setTimeout(async () => {
        if (stopped || activeSocket !== sock) return;
        try {
          const code = await sock.requestPairingCode(config.pairingNumber);
          logger.info({ pairingCode: code, pairingNumber: config.pairingNumber }, 'Código de vinculación (solo consola local; no lo compartas)');
        } catch (error) {
          logger.error({ error: error.message }, 'No se pudo solicitar el código de vinculación');
        }
      }, 3000);
    }
  })();
  try {
    await bootPromise;
  } finally {
    bootPromise = null;
  }
}

for (const jid of await readStore('known-chats', [])) {
  if (typeof jid === 'string') knownChats.add(jid);
}
await startSocket();

const persistTimer = setInterval(() => {
  persistKnownChats(knownChats).catch((error) => logger.error({ error: error.message }, 'No se pudieron guardar los chats conocidos'));
}, 60_000);
persistTimer.unref();

async function shutdown(signal, restart = false) {
  if (stopped) return;
  stopped = true;
  clearInterval(persistTimer);
  if (reconnectTimer) clearTimeout(reconnectTimer);
  try {
    await persistKnownChats(knownChats);
    activeSocket?.end(undefined);
  } catch (error) {
    logger.error({ error: error.message }, 'Error al cerrar');
  }
  logger.info(`${config.name} detenido (${signal})`);
  const managed = process.env.PM2_HOME || process.env.pm_id || process.env.INVOCATION_ID || process.env.SUPERVISOR_PID;
  if (restart && !managed) {
    setTimeout(() => {
      const child = spawn(process.execPath, [path.join(config.root, 'index.js')], {
        cwd: config.root,
        env: process.env,
        detached: true,
        stdio: 'ignore',
      });
      child.once('error', (error) => logger.error({ error: error.message }, 'No se pudo iniciar el proceso nuevo'));
      child.unref();
      setTimeout(() => process.exit(0), 100);
    }, 1000);
    return;
  }
  process.exit(0);
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('bot:restart', () => shutdown('owner restart', true));
process.once('bot:shutdown', () => shutdown('owner shutdown'));
process.on('unhandledRejection', (error) => logger.error({ error: error?.message }, 'Promesa sin manejar'));
