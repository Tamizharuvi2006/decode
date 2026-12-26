# Decode CIN

Decode CIN checks Indian Corporate Identity Number (CIN) and Limited Liability Partnership Identification Number (LLPIN) formats. Explore identifier segments, review formatting adjustments, and validate batches of up to 5,000 identifiers in your browser.

A valid format does not establish that an entity exists or is currently registered. Confirm registration details with MCA.

## Getting started

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. No credentials or external services are required for format validation.

```sh
npm test
npm run typecheck
npm run lint
npm run build
npm audit
```

## Features

- Single and batch CIN and LLPIN format checks with searchable, paginated results.
- Interactive segment explanations and reference labels.
- Visible, conservative input formatting adjustments and duplicate detection.
- Responsive layout and keyboard-accessible controls.
- Optional government dataset enrichment, disabled in the default production build.

## Architecture

The React and Vite client runs the validation engine in `src/core/` using local reference maps in `src/data/`. The optional `api/company-lookup.mjs` Vercel function uses server-only credentials. Its source and Redis integration in `server/` provide shared request limits, atomic budgets, caching and lease-based deduplication. The validator continues working if the function or external services are unavailable.

The API entry point is bundled for Node ESM. After editing server code, run `npm run build:api` and commit the regenerated `api/company-lookup.mjs` alongside the source. The test suite checks that the bundle is current and loads in standalone Node.

## Deployment

Import the repository into Vercel as a Vite project. Use the repository root, `npm run build`, and `dist` as the output directory. Keep `OGD_LOOKUP_ENABLED=false`, `VITE_AUTO_COMPANY_LOOKUP=false` and `VITE_COMPANY_LOOKUP_ENABLED=false` for the initial deployment. No OGD or Redis credentials are needed for this configuration.

Vercel detects the Node.js function in `api/`. See [Vercel’s Vite guide](https://vercel.com/docs/frameworks/frontend/vite) and [environment variable guide](https://vercel.com/docs/environment-variables). The [deployment readiness report](PHASE4_3_DEPLOYMENT_READINESS.md) contains the publication and verification checklist.

## Optional local enrichment

Copy `.env.example` to `.env.local` and enter credentials privately. Set `VITE_COMPANY_LOOKUP_ENABLED=true` to show lookup controls locally. For an offline UI demonstration, set `OGD_MOCK=1` in the shell before starting Vite. For real local lookup, configure `OGD_API_KEY` and confirm usage permissions first. The development server can use the optional Upstash variables for shared limits. Restart Vite after changes.

Never commit `.env.local` or put credentials in variables prefixed with `VITE_`. Public Vite variables are embedded in the browser bundle. Production lookup requires independent server approval and configuration. See `.env.example` for the server-only variables and provisional limits.

## Data and privacy

Format checks run locally. When enabled, an explicit company lookup sends the selected identifier to the server and the government dataset service. Dataset records may be historical and do not constitute live MCA verification. Production automatic lookup is disabled. OGD public usage permissions, resource licensing and quotas must be confirmed before enabling public enrichment.

Reference coverage is partial, especially for historical codes. [Sources and limitations](SOURCES.md) lists the official references and interpretation notes. Geist is distributed under the [SIL Open Font License](public/fonts/Geist-LICENSE.txt).
