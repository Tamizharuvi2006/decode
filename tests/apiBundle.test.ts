import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

describe('Vercel function bundle', () => {
  it('matches the current server source', () => {
    const result = spawnSync(process.execPath, ['scripts/build-api.mjs', '--check'], { encoding: 'utf8', timeout: 15000 });
    expect(result.status, result.stderr).toBe(0);
  });

  it('loads outside the repository in plain Node ESM and fails closed', () => {
    const dir = mkdtempSync(join(tmpdir(), 'filesure-function-'));
    const file = join(dir, 'company-lookup.mjs');
    try {
      copyFileSync('api/company-lookup.mjs', file);
      const code = `
        import { createServer } from 'node:http';
        const localFetch = globalThis.fetch;
        globalThis.fetch = async () => { throw Error('Outbound fetch forbidden'); };
        const { default: handler } = await import(process.argv[1]);
        const server = createServer((req, res) => { void handler(req, res); });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        try {
          const url = 'http://127.0.0.1:' + server.address().port;
          const get = await localFetch(url);
          const post = await localFetch(url, { method: 'POST', headers: {
            'content-type': 'application/json', 'x-forwarded-for': '192.0.2.1'
          }, body: JSON.stringify({ identifier: 'U62013MH2023PTC411571' }) });
          const body = await post.json();
          if (get.status !== 405 || post.status !== 503 || body.error !== 'configuration') process.exitCode = 1;
        } finally { await new Promise(resolve => server.close(resolve)); }
      `;
      const result = spawnSync(process.execPath, ['--input-type=module', '-e', code, pathToFileURL(file).href], {
        encoding: 'utf8', timeout: 15000,
        env: { SystemRoot: process.env.SystemRoot, VERCEL: '1', OGD_LOOKUP_ENABLED: 'false' },
      });
      expect(result.status, result.stderr).toBe(0);
      const enabledCode = `
        import { createServer } from 'node:http';
        const localFetch = globalThis.fetch;
        let redis = 0, ogd = 0;
        globalThis.fetch = async (input, init) => {
          const url = new URL(String(input));
          if (url.origin === 'https://example.upstash.io') {
            redis++;
            const script = JSON.parse(init.body)[1];
            return Response.json({ result: script.includes("local t = redis.call('TIME')") ? ['owner'] : 1 });
          }
          if (url.origin === 'https://api.data.gov.in') {
            ogd++;
            return Response.json({ status: 'ok', records: [{ CIN: 'U62013MH2023PTC411571', CompanyName: 'TEST COMPANY' }] });
          }
          throw Error('Unexpected outbound request');
        };
        const { default: handler } = await import(process.argv[1]);
        const server = createServer((req, res) => { void handler(req, res); });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        try {
          const response = await localFetch('http://127.0.0.1:' + server.address().port, {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '192.0.2.1' },
            body: JSON.stringify({ identifier: 'U62013MH2023PTC411571' })
          });
          const body = await response.json();
          if (response.status !== 200 || body.profile?.name !== 'TEST COMPANY' || redis !== 2 || ogd !== 1) process.exitCode = 1;
        } finally { await new Promise(resolve => server.close(resolve)); }
      `;
      const enabled = spawnSync(process.execPath, ['--input-type=module', '-e', enabledCode, pathToFileURL(file).href], {
        encoding: 'utf8', timeout: 15000, env: {
          SystemRoot: process.env.SystemRoot, VERCEL: '1', OGD_LOOKUP_ENABLED: 'true',
          OGD_API_KEY: 'test-only', UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
          UPSTASH_REDIS_REST_TOKEN: 'test-only',
        },
      });
      expect(enabled.status, enabled.stderr).toBe(0);
    } finally {
      unlinkSync(file);
      rmdirSync(dir);
    }
  });
});
