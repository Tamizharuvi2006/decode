import { createHash, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { describe, expect, it, vi } from 'vitest';
import { createDistributedOgdService, FINISH, UpstashRest, type RedisEval } from '../server/upstash';

// Explicit opt-in only. All OGD responses are synthetic; no government key is used.
describe.skipIf(process.env.RUN_UPSTASH_TESTS !== '1')('live Upstash isolated namespace', () => {
  it('verifies connectivity, cache, expiration, rate limiting and atomic budgets', async () => {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) throw Error('Upstash test credentials are not configured');
    // Count EVAL plus every possible redis.call in the script. This deliberately
    // overestimates branches and stops before sending a request over the cap.
    let estimatedCommands = 0, requests = 0, cleaningUp = false;
    const latencies: number[] = [];
    const statuses: number[] = [];
    let transportFailures = 0;
    const guardedFetch: typeof fetch = async (input, init) => {
      const command = JSON.parse(String(init?.body)) as unknown[];
      if (command[0] !== 'EVAL' || typeof command[1] !== 'string') throw Error('Unexpected Redis command');
      const cost = 1 + (command[1].match(/redis\.call\s*\(/g)?.length ?? 0);
      // One command was attempted in the previous probe; reserve four for cleanup.
      if (estimatedCommands + cost > (cleaningUp ? 499 : 495)) throw Error('Redis test command cap reached');
      estimatedCommands += cost;
      requests++;
      const start = performance.now();
      try {
        const response = await fetch(input, init);
        statuses.push(response.status);
        return response;
      } catch {
        transportFailures++;
        throw Error('Redis transport unavailable');
      }
      finally { latencies.push(performance.now() - start); }
    };
    const rest = new UpstashRest(url, token, guardedFetch);
    const namespace = 'filesure:test:' + randomUUID();
    const prefix = '{' + namespace + '}:';
    const touched = new Set<string>();
    const redis: RedisEval = {
      async eval(script, keys, args) {
        if (!keys.every(key => key.startsWith(prefix))) throw Error('Invalid test namespace');
        keys.forEach(key => touched.add(key));
        return rest.eval(script, keys, args);
      },
    };
    const fetcher = vi.fn(async (input: URL | RequestInfo) => {
      const id = new URL(String(input)).searchParams.get('filters[CIN]');
      return new Response(JSON.stringify({
        status: 'ok', records: id === 'U62013MH2023PTC411571' ? [{ CIN: id, CompanyName: 'TEST COMPANY' }] : [],
      }));
    });
    const service = createDistributedOgdService({
      redis, namespace, key: 'mock-only', clientHashSecret: token, fetcher,
      limits: { clientPerMinute: 5, daily: 3, monthly: 3 },
    });
    const cin = 'U62013MH2023PTC411571';
    try {
      expect(await rest.eval('return 1', [], [])).toBe(1);
      const concurrent = await Promise.all(Array.from({ length: 4 }, (_, i) => service(cin, 'client-' + i)));
      expect(concurrent.every(result => result.ok)).toBe(true);
      expect(fetcher).toHaveBeenCalledTimes(1);
      const positiveKey = [...touched].find(key => key.startsWith(prefix + 'cache:'));
      if (!positiveKey) throw Error('Missing isolated positive cache key');
      const positiveTtl = Number(await rest.eval("return redis.call('PTTL', KEYS[1])", [positiveKey], []));
      expect(positiveTtl).toBeGreaterThan(86000000);
      expect(positiveTtl).toBeLessThanOrEqual(86400000);
      for (let i = 0; i < 5; i++) expect((await service(cin, 'rate-client')).ok).toBe(true);
      expect(await service(cin, 'rate-client')).toMatchObject({ ok: false, error: 'rate_limited' });
      expect(await service('AAA-5960', 'negative')).toEqual({ ok: false, error: 'not_found' });
      const negativeKey = prefix + 'cache:' + createHash('sha256').update('AAA-5960').digest('hex');
      expect(touched.has(negativeKey)).toBe(true);
      const ttl = Number(await rest.eval("return redis.call('PTTL', KEYS[1])", [negativeKey], []));
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(600000);
      await rest.eval("return redis.call('PEXPIRE', KEYS[1], 1)", [negativeKey], []);
      await new Promise(resolve => setTimeout(resolve, 30));
      expect(await service('AAA-5960', 'negative-2')).toEqual({ ok: false, error: 'not_found' });
      expect(await service('AAA-0001', 'over-budget')).toMatchObject({ ok: false, error: 'budget_exhausted' });
      expect(fetcher).toHaveBeenCalledTimes(3);

      // Removing only the isolated day counter leaves the monthly cap active.
      const dayKey = [...touched].find(key => key.startsWith(prefix + 'day:'));
      if (!dayKey) throw Error('Missing isolated budget key');
      await rest.eval("return redis.call('DEL', KEYS[1])", [dayKey], []);
      expect(await service('AAA-0002', 'monthly-cap')).toMatchObject({ ok: false, error: 'budget_exhausted' });
      const dailyService = createDistributedOgdService({
        redis, namespace, key: 'mock-only', clientHashSecret: token, fetcher,
        limits: { clientPerMinute: 5, daily: 1, monthly: 10 },
      });
      expect(await dailyService('AAA-0002', 'daily-first')).toEqual({ ok: false, error: 'not_found' });
      expect(await dailyService('AAA-0003', 'daily-cap')).toMatchObject({ ok: false, error: 'budget_exhausted' });

      // Exercise expiry and ensure a stale owner cannot overwrite a new lease.
      const cache = prefix + 'fence:cache', lock = prefix + 'fence:lock';
      touched.add(cache); touched.add(lock);
      await rest.eval("return redis.call('SET', KEYS[1], 'old', 'PX', 1)", [lock], []);
      await new Promise(resolve => setTimeout(resolve, 30));
      expect(await rest.eval("return redis.call('GET', KEYS[1])", [lock], [])).toBeNull();
      await rest.eval("return redis.call('SET', KEYS[1], 'new', 'PX', 10000)", [lock], []);
      expect(await rest.eval(FINISH, [cache, lock], ['old', 'stale', 10000])).toBe(0);
      expect(await rest.eval(FINISH, [cache, lock], ['new', 'fresh', 10000])).toBe(1);
      expect(await rest.eval("return redis.call('GET', KEYS[1])", [cache], [])).toBe('fresh');

      const offline = createDistributedOgdService({
        redis: { eval: async () => { throw Error('simulated outage'); } },
        key: 'mock-only', clientHashSecret: token, fetcher, namespace,
      });
      expect(await offline(cin, 'offline')).toEqual({ ok: false, error: 'unavailable' });
      expect(fetcher).toHaveBeenCalledTimes(4);
    } finally {
      cleaningUp = true;
      const keys = [...touched].filter(key => key.startsWith(prefix));
      try {
        if (keys.length) {
          await rest.eval("return redis.call('DEL', unpack(KEYS))", keys, []);
          expect(await rest.eval("return redis.call('EXISTS', unpack(KEYS))", keys, [])).toBe(0);
        }
      } finally {
        const sorted = [...latencies].sort((a, b) => a - b);
        console.info('Live Redis metrics', JSON.stringify({ requests, statuses, transportFailures, estimatedCommandUpperBound: estimatedCommands,
          medianMs: Math.round(sorted[Math.floor(sorted.length / 2)] ?? 0),
          maxMs: Math.round(sorted.at(-1) ?? 0), isolatedKeys: keys.length }));
      }
    }
  }, 60000);
});
