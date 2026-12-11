import { config } from '../config.js';
import { allowRequest } from './rate-limit.js';

export async function request(url, options = {}) {
  const origin = new URL(url).origin;
  if (!allowRequest(`provider:${origin}`, config.maxRequestsPerMinute)) {
    throw new Error(`Se alcanzó el límite local de solicitudes para ${origin}.`);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? config.requestTimeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: { 'user-agent': 'unfaithful-bot/1.0 (WhatsApp bot)', ...options.headers },
    });
    if (!response.ok) {
      throw new Error(`El proveedor respondió HTTP ${response.status}.`);
    }
    return response;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('El proveedor tardó demasiado en responder.');
    const cause = error.cause?.code ? `${error.cause.code}: ${error.cause.message}` : error.message;
    throw new Error(`No se pudo completar la solicitud al proveedor: ${cause}`, { cause: error });
  } finally {
    clearTimeout(timer);
  }
}

export async function getJson(url, options) {
  const response = await request(url, options);
  return response.json();
}

export async function postJson(url, body, options = {}) {
  return getJson(url, {
    ...options,
    method: 'POST',
    headers: { 'content-type': 'application/json', ...options.headers },
    body: JSON.stringify(body),
  });
}
