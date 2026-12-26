import { describe, expect, it, vi } from 'vitest';
import { createDistributedOgdService, parseLimits, UpstashRest } from '../server/upstash';
import { validateIdentifier } from '../src/core/validate';
import { LuaRedis } from './support/redisLuaHarness.mjs';

const cin = 'U62013MH2023PTC411571';
const llp = 'AAA-5960';
const response = (id: string, found = true) => new Response(JSON.stringify({
  status: 'ok', records: found ? [{ CIN: id, CompanyName: 'EXAMPLE COMPANY' }] : [],
}));

function setup(limits = { clientPerMinute: 5, daily: 100, monthly: 1000 }) {
  const redis = new LuaRedis();
  const fetcher = vi.fn(async (url: URL | RequestInfo) =>
    response(new URL(String(url)).searchParams.get('filters[CIN]')!));
  const service = createDistributedOgdService({
    redis, key: 'test-only', clientHashSecret: 'test-secret', namespace: 'filesure:test:unit',
    limits, now: () => redis.time, fetcher, sleep: () => new Promise(resolve => setTimeout(resolve, 25)),
  });
  return { redis, fetcher, service };
}

describe('distributed company lookup', () => {
  it('parses bounded positive application limits', () => {
    expect(parseLimits({})).toEqual({ clientPerMinute: 5, daily: 100, monthly: 1000 });
    expect(parseLimits({ OGD_DAILY_BUDGET: '0' })).toBeUndefined();
    expect(parseLimits({ OGD_MONTHLY_BUDGET: '1e6' })).toBeUndefined();
    expect(parseLimits({ OGD_CLIENT_PER_MINUTE: '12' })?.clientPerMinute).toBe(12);
  });
  it('caches positive results for 24 hours without another upstream attempt', async () => {
    const { redis, fetcher, service } = setup();
    expect((await service(cin, 'a')).ok).toBe(true);
    expect((await service(cin, 'b')).ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    redis.advance(86400001);
    expect((await service(cin, 'c')).ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('caches negative results for ten minutes', async () => {
    const { redis, fetcher, service } = setup();
    fetcher.mockImplementation(async () => response(llp, false));
    expect(await service(llp, 'a')).toEqual({ ok: false, error: 'not_found' });
    expect(await service(llp, 'b')).toEqual({ ok: false, error: 'not_found' });
    redis.advance(600001);
    await service(llp, 'c');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('coalesces concurrent misses across separate service instances', async () => {
    const { redis, fetcher, service } = setup();
    fetcher.mockImplementation(async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
      return response(cin);
    });
    const other = createDistributedOgdService({
      redis, key: 'test-only', clientHashSecret: 'test-secret', namespace: 'filesure:test:unit',
      now: () => redis.time, fetcher, sleep: () => new Promise(resolve => setTimeout(resolve, 25)),
    });
    const results = await Promise.all([service(cin, 'a'), ...Array.from({ length: 9 }, (_, i) => other(cin, 'b' + i))]);
    expect(results.every(r => r.ok)).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('enforces per-client limits even on cache hits and resets after a minute', async () => {
    const { redis, fetcher, service } = setup();
    for (let i = 0; i < 5; i++) expect((await service(cin, 'a')).ok).toBe(true);
    expect(await service(cin, 'a')).toEqual({ ok: false, error: 'rate_limited', retryAt: redis.time + 60000 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    redis.advance(60001);
    expect((await service(cin, 'a')).ok).toBe(true);
  });
  it('atomically caps distinct concurrent misses', async () => {
    const { fetcher, service } = setup({ clientPerMinute: 5, daily: 2, monthly: 10 });
    const ids = ['AAA-0001', 'AAA-0002', 'AAA-0003', 'AAA-0004'];
    const results = await Promise.all(ids.map((id, i) => service(id, 'client' + i)));
    expect(results.filter(r => r.ok)).toHaveLength(2);
    expect(results.filter(r => !r.ok && r.error === 'budget_exhausted')).toHaveLength(2);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('does not charge cache hits to the global budget', async () => {
    const { fetcher, service } = setup({ clientPerMinute: 5, daily: 1, monthly: 1 });
    expect((await service(cin, 'a')).ok).toBe(true);
    expect((await service(cin, 'b')).ok).toBe(true);
    expect(await service(llp, 'c')).toMatchObject({ ok: false, error: 'budget_exhausted' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('counts failed upstream attempts and does not cache service failures', async () => {
    const { fetcher, service } = setup({ clientPerMinute: 5, daily: 2, monthly: 10 });
    fetcher.mockImplementation(async () => new Response(null, { status: 503 }));
    expect(await service(cin, 'a')).toEqual({ ok: false, error: 'unavailable' });
    expect(await service(cin, 'a')).toEqual({ ok: false, error: 'unavailable' });
    expect(await service(cin, 'a')).toMatchObject({ ok: false, error: 'budget_exhausted' });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('resets daily budgets while retaining monthly budgets', async () => {
    const { redis, service } = setup({ clientPerMinute: 5, daily: 1, monthly: 2 });
    await service(cin, 'a');
    expect(await service(llp, 'b')).toMatchObject({ ok: false, error: 'budget_exhausted', retryAt: Date.UTC(2026, 0, 2) });
    redis.advance(86400000);
    expect((await service(llp, 'b')).ok).toBe(true);
    expect(await service('AAA-0001', 'c')).toMatchObject({ ok: false, error: 'budget_exhausted', retryAt: Date.UTC(2026, 1, 1) });
    redis.time = Date.UTC(2026, 1, 1);
    expect((await service('AAA-0001', 'c')).ok).toBe(true);
  });
  it('fails closed when Redis is unavailable before contacting OGD', async () => {
    const { redis, fetcher, service } = setup();
    redis.fail = true;
    expect(await service(cin, 'a')).toEqual({ ok: false, error: 'unavailable' });
    expect(fetcher).not.toHaveBeenCalled();
    expect(validateIdentifier(cin).status).toBe('valid');
  });
  it('rejects invalid identifiers before using Redis', async () => {
    const { redis, fetcher, service } = setup();
    expect(await service('bad', 'a')).toEqual({ ok: false, error: 'invalid' });
    expect(redis.commands).toBe(0);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('fails closed if Redis cannot save after the upstream attempt', async () => {
    const { redis, fetcher, service } = setup();
    fetcher.mockImplementation(async () => { redis.fail = true; return response(cin); });
    expect(await service(cin, 'a')).toEqual({ ok: false, error: 'unavailable' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('rejects corrupt cached records without an upstream call', async () => {
    const { redis, fetcher, service } = setup();
    await service(cin, 'a');
    // Simulate a corrupt cache entry through the test Redis model.
    await redis.eval("redis.call('SET', KEYS[1], ARGV[1], 'PX', 10000); return 1", [
      '{filesure:test:unit}:cache:' + (await import('node:crypto')).createHash('sha256').update(cin).digest('hex'),
    ], ['not-json']);
    expect(await service(cin, 'b')).toEqual({ ok: false, error: 'unavailable' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('Upstash REST boundary', () => {
  it('uses authenticated POST with redirects disabled and no URL credentials', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ result: ['ok'] })));
    const redis = new UpstashRest('https://example.upstash.io', 'test-token', fetcher);
    expect(await redis.eval('return 1', ['key'], [1])).toEqual(['ok']);
    expect(fetcher).toHaveBeenCalledWith('https://example.upstash.io', expect.objectContaining({
      method: 'POST', redirect: 'error', headers: expect.objectContaining({ authorization: 'Bearer test-token' }),
    }));
  });
  it.each(['http://example.upstash.io', 'https://evil.example', 'https://x.upstash.io/path', 'https://user@x.upstash.io'])(
    'rejects unsafe URL configuration', url => {
      expect(() => new UpstashRest(url, 'test-token')).toThrow('Invalid Redis configuration');
    },
  );
  it('redacts errors and never retries an ambiguous write', async () => {
    const fetcher = vi.fn(async () => { throw Error('sensitive provider detail'); });
    const redis = new UpstashRest('https://example.upstash.io', 'test-token', fetcher);
    await expect(redis.eval('return 1', [], [])).rejects.toThrow('Redis unavailable');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('rejects malformed provider responses', async () => {
    const redis = new UpstashRest('https://example.upstash.io', 'test-token', async () => new Response('{"error":"bad"}'));
    await expect(redis.eval('return 1', [], [])).rejects.toThrow('Redis unavailable');
  });
});
