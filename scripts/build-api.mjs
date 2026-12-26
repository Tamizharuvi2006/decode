import { build } from 'esbuild';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outfile = resolve(root, 'api/company-lookup.mjs');
const check = process.argv.includes('--check');
const result = await build({
  absWorkingDir: root,
  entryPoints: ['server/company-lookup-entry.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  legalComments: 'none',
  write: !check,
  logLevel: 'silent',
});

// Vercel discovers the checked-in .mjs entry point before building the site.
if (check) {
  const existing = await readFile(outfile);
  if (!existing.equals(Buffer.from(result.outputFiles[0].contents))) {
    throw Error('API bundle is stale. Run npm run build:api and commit the result.');
  }
}
