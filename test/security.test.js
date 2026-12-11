import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafePublicUrl, parseArithmetic } from '../lib/security.js';

test('calculator parses arithmetic without evaluating JavaScript', () => {
  assert.equal(parseArithmetic('2 + 3 * (4 - 1)'), 11);
  assert.equal(parseArithmetic('2^3'), 8);
  assert.throws(() => parseArithmetic('1/0'), /dividir por cero/);
  assert.throws(() => parseArithmetic('process.exit()'), /no válida/);
  assert.throws(() => parseArithmetic('1 +'), /incompleta/);
});

test('public URL validation rejects local and unsafe schemes', () => {
  assert.equal(isSafePublicUrl('https://example.com/path'), true);
  assert.equal(isSafePublicUrl('file:///etc/passwd'), false);
  assert.equal(isSafePublicUrl('http://127.0.0.1/'), false);
  assert.equal(isSafePublicUrl('http://192.0.2.1/'), false);
  assert.equal(isSafePublicUrl('http://[::ffff:127.0.0.1]/'), false);
  assert.equal(isSafePublicUrl('http://localhost/'), false);
  assert.equal(isSafePublicUrl('https://user:pass@example.com/'), false);
});
