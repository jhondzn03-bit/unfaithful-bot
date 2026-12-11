import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { config } from '../config.js';

const directory = path.join(config.root, 'database');
const validId = /^[a-zA-Z0-9_-]+$/;

export async function readStore(name, fallback = {}) {
  if (!validId.test(name)) throw new Error('Nombre de almacén no válido.');
  try {
    return JSON.parse(await readFile(path.join(directory, `${name}.json`), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return structuredClone(fallback);
    throw new Error(`No se pudo leer el almacén ${name}: ${error.message}`, { cause: error });
  }
}

export async function writeStore(name, value) {
  if (!validId.test(name)) throw new Error('Nombre de almacén no válido.');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const target = path.join(directory, `${name}.json`);
  const temporary = `${target}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  try {
    await rename(temporary, target);
  } catch (error) {
    const { rm } = await import('node:fs/promises');
    await rm(temporary, { force: true });
    throw error;
  }
}

export async function updateStore(name, fallback, updater) {
  const store = await readStore(name, fallback);
  const result = await updater(store);
  await writeStore(name, store);
  return result;
}

export const groupStoreName = (jid) => `group-${Buffer.from(jid).toString('hex')}`;
export const userStoreName = (jid) => `user-${Buffer.from(jid).toString('hex')}`;
