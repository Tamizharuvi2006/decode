import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { LookupResponse } from '../src/features/company-intelligence/types';
import { fetchOgdRecord, identifierKind } from './ogd';

export interface RedisEval {
  eval(script: string, keys: string[], args: (string | number)[]): Promise<unknown>;
}

export interface RedisLimits {
  clientPerMinute: number;
  daily: number;
  monthly: number;
}

export const DEFAULT_LIMITS: RedisLimits = { clientPerMinute: 5, daily: 100, monthly: 1000 };

export function parseLimits(env: Record<string, string | undefined>): RedisLimits | undefined {
  const read = (name: string, fallback: number) => {
    const value = env[name];
    if (value === undefined || value === '') return fallback;
    if (!/^[1-9]\d{0,5}$/.test(value)) return NaN;
    return Number(value);
  };
  const limits = {
    clientPerMinute: read('OGD_CLIENT_PER_MINUTE', 5),
    daily: read('OGD_DAILY_BUDGET', 100),
    monthly: read('OGD_MONTHLY_BUDGET', 1000),
  };
  return Object.values(limits).every(Number.isSafeInteger) ? limits : undefined;
}

// A single EVAL serializes rate checks, cache reads, lock acquisition and budget reservation.
export const ACQUIRE = `
local t = redis.call('TIME')
local ms = tonumber(t[1]) * 1000.0 + math.floor(tonumber(t[2]) / 1000)
if math.floor(ms / 86400000) ~= tonumber(ARGV[1]) then return {'clock'} end
local count = tonumber(redis.call('GET', KEYS[3]) or '0')
if not count or count < 0 then return {'invalid'} end
if count > 0 then
  local ttl = redis.call('PTTL', KEYS[3])
  if ttl <= 0 then return {'invalid'} end
  if count >= tonumber(ARGV[2]) then return {'rate', ms + ttl} end
end
local n = redis.call('INCR', KEYS[3])
if n == 1 then redis.call('PEXPIRE', KEYS[3], 60000) end
local cached = redis.call('GET', KEYS[1])
if cached then return {'hit', cached} end
if redis.call('GET', KEYS[2]) then return {'busy'} end
local day = tonumber(redis.call('GET', KEYS[4]) or '0')
local month = tonumber(redis.call('GET', KEYS[5]) or '0')
if not day or not month or day < 0 or month < 0 then return {'invalid'} end
if day >= tonumber(ARGV[3]) or month >= tonumber(ARGV[4]) then
  local reset = 0
  if day >= tonumber(ARGV[3]) then reset = tonumber(ARGV[5]) end
  if month >= tonumber(ARGV[4]) then reset = math.max(reset, tonumber(ARGV[6])) end
  return {'budget', reset}
end
local d = redis.call('INCR', KEYS[4])
if d == 1 then redis.call('PEXPIREAT', KEYS[4], ARGV[5]) end
local m = redis.call('INCR', KEYS[5])
if m == 1 then redis.call('PEXPIREAT', KEYS[5], ARGV[6]) end
redis.call('SET', KEYS[2], ARGV[7], 'PX', 15000)
return {'owner'}
`;

export const FINISH = `
if redis.call('GET', KEYS[2]) ~= ARGV[1] then return 0 end
if ARGV[2] ~= '' then redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3]) end
redis.call('DEL', KEYS[2])
return 1
`;

export const POLL = `
local cached = redis.call('GET', KEYS[1])
if cached then return {'hit', cached} end
if redis.call('GET', KEYS[2]) then return {'busy'} end
return {'gone'}
`;

export class UpstashRest implements RedisEval {
  private readonly url: string;
  private readonly token: string;
  constructor(url: string, token: string, private readonly fetcher: typeof fetch = fetch) {
    let parsed: URL;
    try { parsed = new URL(url); } catch { throw new Error('Invalid Redis configuration'); }
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.upstash.io') ||
      parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash ||
      parsed.pathname !== '/' || !token.trim()) throw new Error('Invalid Redis configuration');
    this.url = parsed.origin;
    this.token = token;
  }

  async eval(script: string, keys: string[], args: (string | number)[]) {
    try {
      const response = await this.fetcher(this.url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(2500),
        headers: { authorization: 'Bearer ' + this.token, 'content-type': 'application/json' },
        body: JSON.stringify(['EVAL', script, keys.length, ...keys, ...args]),
      });
      if (!response.ok) throw new Error();
      const reader = response.body?.getReader();
      if (!reader) throw new Error();
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        if (size > 131072) { await reader.cancel(); throw new Error(); }
        chunks.push(part.value);
      }
      const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!body || typeof body !== 'object' || !('result' in body) || 'error' in body) throw new Error();
      return body.result;
    } catch {
      // Never surface provider URLs, credentials, response bodies or fetch errors.
      throw new Error('Redis unavailable');
    }
  }
}

function cachedResult(value: unknown, id: string): LookupResponse | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const parsed = JSON.parse(value) as LookupResponse;
    if (parsed?.ok === false && parsed.error === 'not_found') return parsed;
    if (parsed?.ok === true && parsed.profile?.identifier === id &&
      parsed.profile.kind === identifierKind(id) && typeof parsed.profile.name === 'string' &&
      parsed.profile.name.trim()) return parsed;
  } catch { /* Corrupt cache entries fail closed. */ }
  return undefined;
}

export interface DistributedOptions {
  redis: RedisEval;
  key: string;
  clientHashSecret: string;
  namespace?: string;
  limits?: RedisLimits;
  now?: () => number;
  fetcher?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export function createDistributedOgdService(options: DistributedOptions) {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const limits = options.limits ?? DEFAULT_LIMITS;
  const namespace = options.namespace ?? 'filesure:ogd:v1';
  if (!/^[a-zA-Z0-9:_-]{1,100}$/.test(namespace) ||
    !Object.values(limits).every(n => Number.isSafeInteger(n) && n > 0 && n <= 999999)) {
    return async (): Promise<LookupResponse> => ({ ok: false, error: 'configuration' });
  }
  // Hash tags keep all script keys in one Redis cluster slot.
  const prefix = '{' + namespace + '}:';
  const unavailable: LookupResponse = { ok: false, error: 'unavailable' };
  return async (id: string, client: string): Promise<LookupResponse> => {
    const kind = identifierKind(id);
    if (!kind) return { ok: false, error: 'invalid' };
    if (!options.key || !options.clientHashSecret || !client) return { ok: false, error: 'configuration' };
    try {
      const time = now();
      const date = new Date(time);
      const day = date.toISOString().slice(0, 10);
      const month = day.slice(0, 7);
      const dayEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
      const monthEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
      const idHash = createHash('sha256').update(id).digest('hex');
      const clientHash = createHmac('sha256', options.clientHashSecret).update(client).digest('hex');
      const keys = [prefix + 'cache:' + idHash, prefix + 'lock:' + idHash,
        prefix + 'client:' + clientHash, prefix + 'day:' + day, prefix + 'month:' + month];
      const owner = randomUUID();
      const reply = await options.redis.eval(ACQUIRE, keys, [
        Math.floor(time / 86400000), limits.clientPerMinute, limits.daily, limits.monthly,
        dayEnd, monthEnd, owner,
      ]);
      if (!Array.isArray(reply)) return unavailable;
      if (reply[0] === 'hit') return cachedResult(reply[1], id) ?? unavailable;
      if (reply[0] === 'rate' || reply[0] === 'budget') {
        const retryAt = Number(reply[1]);
        return {
          ok: false, error: reply[0] === 'rate' ? 'rate_limited' : 'budget_exhausted',
          ...(Number.isFinite(retryAt) && retryAt > time ? { retryAt } : {}),
        };
      }
      if (reply[0] === 'busy') {
        // Waiters never reserve another upstream attempt. Bound polling and fail closed.
        for (const delay of [200, 400, 800, 1200, 1600, 2000]) {
          await sleep(delay);
          const polled = await options.redis.eval(POLL, keys.slice(0, 2), []);
          if (!Array.isArray(polled)) return unavailable;
          if (polled[0] === 'hit') return cachedResult(polled[1], id) ?? unavailable;
          if (polled[0] !== 'busy') return unavailable;
        }
        return unavailable;
      }
      if (reply[0] !== 'owner') return unavailable;
      const result = await fetchOgdRecord(id, kind, options.key, options.fetcher, now);
      const cacheable = result.ok || result.error === 'not_found';
      const saved = await options.redis.eval(FINISH, keys.slice(0, 2), [
        owner, cacheable ? JSON.stringify(result) : '',
        result.ok ? 86400000 : 600000,
      ]);
      return saved === 1 ? result : unavailable;
    } catch {
      return unavailable;
    }
  };
}
