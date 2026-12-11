import { isIP } from 'node:net';
import { lookup } from 'node:dns/promises';

export const normalizeNumber = (jid = '') => jid.split('@')[0].split(':')[0].replace(/\D/g, '');

function isPublicIp(address) {
  const version = isIP(address);
  if (version === 4) {
    const [a, b, c] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113) || a >= 224);
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7);
      if (isIP(mapped) === 4) return isPublicIp(mapped);
      const words = mapped.split(':');
      if (words.length === 2) {
        const hex = words.map((word) => Number.parseInt(word, 16));
        return isPublicIp(`${hex[0] >> 8}.${hex[0] & 255}.${hex[1] >> 8}.${hex[1] & 255}`);
      }
    }
    return !(normalized === '::' || normalized === '::1' ||
      /^f[cd]/.test(normalized) || /^fe[89ab]/.test(normalized) ||
      normalized.startsWith('ff') || normalized.startsWith('2001:db8:'));
  }
  return false;
}

export function isSafePublicUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return false;
  const unwrapped = host.replace(/^\[|\]$/g, '');
  if (isIP(unwrapped) && !isPublicIp(unwrapped)) return false;
  return true;
}

export async function assertPublicUrl(value) {
  if (!isSafePublicUrl(value)) throw new Error('Indica una URL HTTP/HTTPS pública y válida.');
  const host = new URL(value).hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return value;
  const addresses = await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicIp(address))) {
    throw new Error('El dominio no resuelve a una dirección pública.');
  }
  return value;
}

export function safeFileName(value, fallback = 'archivo') {
  const cleaned = value.normalize('NFKD').replace(/[^\w.-]+/g, '_').slice(0, 80);
  return cleaned || fallback;
}

export function parseArithmetic(expression) {
  const tokens = expression.match(/\d+(?:\.\d+)?|[()+\-*/%^]/g);
  if (!tokens || tokens.join('') !== expression.replace(/\s+/g, '')) throw new Error('Expresión matemática no válida.');
  let index = 0;
  const parsePrimary = () => {
    const token = tokens[index++];
    if (token === undefined) throw new Error('Expresión incompleta.');
    if (token === '+') return parsePrimary();
    if (token === '-') return -parsePrimary();
    if (token === '(') {
      const value = parseSum();
      if (tokens[index++] !== ')') throw new Error('Falta cerrar un paréntesis.');
      return value;
    }
    const value = Number(token);
    if (!Number.isFinite(value)) throw new Error('Número no válido.');
    return value;
  };
  const parsePower = () => {
    let value = parsePrimary();
    if (tokens[index] === '^') {
      index++;
      value **= parsePower();
    }
    return value;
  };
  const parseProduct = () => {
    let value = parsePower();
    while (['*', '/', '%'].includes(tokens[index])) {
      const operator = tokens[index++];
      const right = parsePower();
      if ((operator === '/' || operator === '%') && right === 0) throw new Error('No se puede dividir por cero.');
      value = operator === '*' ? value * right : operator === '/' ? value / right : value % right;
    }
    return value;
  };
  const parseSum = () => {
    let value = parseProduct();
    while (['+', '-'].includes(tokens[index])) {
      const operator = tokens[index++];
      const right = parseProduct();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  };
  if (tokens.length > 100) throw new Error('La expresión es demasiado larga.');
  const result = parseSum();
  if (index !== tokens.length || !Number.isFinite(result) || Math.abs(result) > 1e100) {
    throw new Error('Expresión no válida o resultado fuera de rango.');
  }
  return result;
}
