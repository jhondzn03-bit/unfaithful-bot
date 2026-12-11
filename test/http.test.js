import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { getJson, request } from '../lib/http.js';

test('HTTP helper sends a valid user-agent and reports provider HTTP errors', async () => {
  const server = createServer((incoming, outgoing) => {
    if (incoming.url === '/error') {
      outgoing.writeHead(503).end('unavailable');
      return;
    }
    outgoing.setHeader('content-type', 'application/json');
    outgoing.end(JSON.stringify({ userAgent: incoming.headers['user-agent'] }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const data = await getJson(`http://127.0.0.1:${port}/ok`);
    assert.equal(data.userAgent, 'unfaithful-bot/1.0 (WhatsApp bot)');
    await assert.rejects(() => request(`http://127.0.0.1:${port}/error`), /HTTP 503/);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
