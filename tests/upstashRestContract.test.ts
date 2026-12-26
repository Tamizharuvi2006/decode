import { describe, expect, it, vi } from 'vitest';
import { createDistributedOgdService, UpstashRest } from '../server/upstash';
import { LuaRedis } from './support/redisLuaHarness.mjs';

describe('Redis REST integration contract', () => {
  it('runs the Lua workflow through the REST command envelope', async () => {
    const model = new LuaRedis();
    const transport = vi.fn(async (_url: URL | RequestInfo, init?: RequestInit) => {
      const command = JSON.parse(String(init?.body)) as [string, string, number, ...Array<string | number>];
      expect(command[0]).toBe('EVAL');
      const keys = command.slice(3, 3 + command[2]).map(String);
      const args = command.slice(3 + command[2]);
      const result = await model.eval(command[1], keys, args);
      return new Response(JSON.stringify({ result }));
    });
    const redis = new UpstashRest('https://example.upstash.io', 'test-token', transport);
    const ogd = vi.fn(async () => new Response(JSON.stringify({
      status: 'ok', records: [{ CIN: 'U62013MH2023PTC411571', CompanyName: 'EXAMPLE' }],
    })));
    const lookup = createDistributedOgdService({
      redis, key: 'test-key', clientHashSecret: 'test-token', now: () => model.time, fetcher: ogd,
    });
    expect((await lookup('U62013MH2023PTC411571', '192.0.2.1')).ok).toBe(true);
    expect((await lookup('U62013MH2023PTC411571', '192.0.2.2')).ok).toBe(true);
    expect(ogd).toHaveBeenCalledTimes(1);
    expect(transport).toHaveBeenCalledTimes(3);
  });
});
