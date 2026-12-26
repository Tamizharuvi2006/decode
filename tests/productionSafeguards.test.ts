import { describe, expect, it, vi } from 'vitest';
import { ACQUIRE, FINISH } from '../server/upstash';
import { createProductionLookup, createRedisLookup, vercelClientAddress } from '../server/production';
import { LuaRedis } from './support/redisLuaHarness.mjs';
import type { IncomingMessage } from 'node:http';

const id = 'U62013MH2023PTC411571';
describe('production safeguards', () => {
  it('keeps production lookup disabled without explicit approval', async () => {
    const lookup = createProductionLookup({ OGD_API_KEY: 'test-only' });
    expect(await lookup(id, 'client')).toEqual({ ok: false, error: 'configuration' });
  });
  it('fails closed for incomplete or unsafe Redis configuration', async () => {
    const lookup = createRedisLookup({
      OGD_API_KEY: 'test-only', UPSTASH_REDIS_REST_URL: 'https://example.invalid',
      UPSTASH_REDIS_REST_TOKEN: 'test-only',
    });
    expect(await lookup(id, 'client')).toEqual({ ok: false, error: 'configuration' });
    expect(await createRedisLookup({ OGD_API_KEY: 'test-only' })(id, 'client')).toEqual({ ok: false, error: 'configuration' });
  });
  it('only trusts a single valid forwarded address on Vercel', () => {
    vi.stubEnv('VERCEL', '1');
    try {
      const req = (value: string) => ({ headers: { 'x-forwarded-for': value } }) as unknown as IncomingMessage;
      expect(vercelClientAddress(req('192.0.2.1'))).toBe('192.0.2.1');
      expect(vercelClientAddress(req('192.0.2.1, 192.0.2.2'))).toBeUndefined();
      expect(vercelClientAddress(req('not-an-ip'))).toBeUndefined();
      vi.stubEnv('VERCEL', '0');
      expect(vercelClientAddress(req('192.0.2.1'))).toBeUndefined();
    } finally { vi.unstubAllEnvs(); }
  });
  it('rejects clock skew before reserving any budget', async () => {
    const redis = new LuaRedis();
    expect(await redis.eval(ACQUIRE, ['c', 'l', 'r', 'd', 'm'], [
      Math.floor(redis.time / 86400000) - 1, 5, 100, 1000, redis.time + 86400000, redis.time + 2592000000, 'owner',
    ])).toEqual(['clock']);
    expect(await redis.eval("return redis.call('GET', KEYS[1])", ['d'], [])).toBeNull();
  });
  it('prevents an expired owner from overwriting a newer lease', async () => {
    const redis = new LuaRedis();
    const keys = ['cache', 'lock', 'client', 'day', 'month'];
    const args = [Math.floor(redis.time / 86400000), 5, 100, 1000, redis.time + 86400000, redis.time + 2592000000];
    expect(await redis.eval(ACQUIRE, keys, [...args, 'old'])).toEqual(['owner']);
    redis.advance(15001);
    expect(await redis.eval(ACQUIRE, keys, [...args, 'new'])).toEqual(['owner']);
    expect(await redis.eval(FINISH, keys.slice(0, 2), ['old', 'stale', 60000])).toBe(0);
    expect(await redis.eval(FINISH, keys.slice(0, 2), ['new', 'fresh', 60000])).toBe(1);
    expect(await redis.eval("return redis.call('GET', KEYS[1])", ['cache'], [])).toBe('fresh');
  });
});
