import { isIP } from 'node:net';
import type { IncomingMessage } from 'node:http';
import { createOgdService } from './ogd';
import { createDistributedOgdService, parseLimits, UpstashRest } from './upstash';

export function createRedisLookup(env: Record<string, string | undefined>, fetcher?: typeof fetch) {
  const fallback = createOgdService({});
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  const key = env.OGD_API_KEY;
  const limits = parseLimits(env);
  if (!url || !token || !key || !limits) return fallback;
  try {
    return createDistributedOgdService({
      redis: new UpstashRest(url, token), key, clientHashSecret: token, limits, fetcher,
    });
  } catch { return fallback; }
}

export function createProductionLookup(env: Record<string, string | undefined>) {
  // Public enrichment requires explicit approval of OGD permissions and quotas.
  return env.OGD_LOOKUP_ENABLED === 'true' ? createRedisLookup(env) : createOgdService({});
}

export function vercelClientAddress(req: IncomingMessage): string | undefined {
  // Vercel overwrites this header. Never trust it on an arbitrary direct server.
  if (process.env.VERCEL !== '1') return undefined;
  const forwarded = req.headers['x-forwarded-for'];
  return typeof forwarded === 'string' && isIP(forwarded.trim()) ? forwarded.trim() : undefined;
}
