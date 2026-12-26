import { createServer } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { createHandler } from '../server/handler';

describe('lookup HTTP boundary', () => {
  it('rejects malformed and cross-origin requests before calling the service', async () => {
    const service = vi.fn(async () => ({ ok: false as const, error: 'not_found' as const }));
    const handler = createHandler(service, { clientAddress: () => '192.0.2.1' });
    const server = createServer((req, res) => { void handler(req, res); });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw Error('Missing local address');
      const url = 'http://127.0.0.1:' + address.port;
      const post = (body: string, origin = url) => fetch(url, {
        method: 'POST', headers: { 'content-type': 'application/json', origin }, body,
      });
      expect((await post('{"identifier":"AAA-5960"}', 'https://example.invalid')).status).toBe(403);
      expect((await post('{"identifier":"AAA-5960","extra":true}')).status).toBe(400);
      expect((await post('x'.repeat(300))).status).toBe(413);
      expect(service).not.toHaveBeenCalled();
      const response = await post('{"identifier":"AAA-5960"}');
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(service).toHaveBeenCalledWith('AAA-5960', '192.0.2.1');
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
  it('fails closed when the trusted client address is unavailable', async () => {
    const service = vi.fn(async () => ({ ok: false as const, error: 'not_found' as const }));
    const handler = createHandler(service, { clientAddress: () => undefined });
    const server = createServer((req, res) => { void handler(req, res); });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw Error('Missing local address');
      const response = await fetch('http://127.0.0.1:' + address.port, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"identifier":"AAA-5960"}',
      });
      expect(response.status).toBe(503);
      expect(service).not.toHaveBeenCalled();
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
