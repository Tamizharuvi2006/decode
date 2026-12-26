# Phase 4.3 — Deployment readiness

## Decision

**GO for publishing the core validator after user approval. NO-GO for public company enrichment.** No deployment, commit, push, purchase or additional OGD/Redis request was made in this phase.

## Preparation and verification

- Initialized an empty local Git repository on `main`; no files were committed or pushed.
- Reviewed the untracked publication candidates and ignore rules. `.env.local`, other environment files, build output, Vercel state, screenshots, archives and historical QA artifacts are excluded. `.env.example` contains empty credential placeholders.
- A local pattern scan checked text files for configured credential values, common token patterns and Windows paths. No findings were in publication candidates. Local-only QA scripts contained machine paths. Binary screenshots and archives were excluded from the text scan and are ignored for publication.
- The Vite configuration builds to `dist`. The `api/company-lookup.ts` Node function is the intended `/api/company-lookup` route. Configuration and handler signatures were reviewed against Vercel documentation. Hosted routing and runtime behavior remain unverified.
- Production defaults hide lookup controls and clearly explain lookup is unavailable. The server independently defaults to disabled. Automatic production lookup remains disabled. The new public build-time UI gate is `VITE_COMPANY_LOOKUP_ENABLED`.
- Full suite: **169 passed**, one opt-in live test skipped. This includes all 168 previous tests and one new UI-gate regression test. Typecheck, lint, production build and npm audit passed, with zero reported vulnerabilities.
- A Chromium smoke test of the static production build validated CIN and LLPIN input and disabled lookup. The browser made no API or external requests and reported no page errors. A scan of built files found no configured credential values.
- The successful live Redis evidence remains in [Phase 4.2](PHASE4_2_LIVE_REDIS_QA.md). No live test was repeated.

## Provider status

The user reports the Upstash dashboard showed Free, 500,000 monthly commands, 250 MB storage, 10 GB bandwidth, Mumbai, TLS and $0.00 cost at inspection. This is the user-reported dashboard snapshot, with no independent console check in this phase. Confirm eviction is disabled. OGD public usage permissions, resource licensing and quotas remain unresolved. Confirm Vercel plan eligibility before deployment.

## Initial Vercel configuration

Import the repository with the Vite preset, repository root, build command `npm run build`, and output directory `dist`. Select a supported Node.js version compatible with Node 22.12 or newer. The core deployment needs no credentials.

| Variable | Initial value |
| --- | --- |
| `OGD_LOOKUP_ENABLED` | `false` |
| `VITE_AUTO_COMPANY_LOOKUP` | `false` |
| `VITE_COMPANY_LOOKUP_ENABLED` | `false` |
| `OGD_API_KEY` | Omit until approved |
| `UPSTASH_REDIS_REST_URL` | Omit until approved |
| `UPSTASH_REDIS_REST_TOKEN` | Omit until approved |
| `OGD_CLIENT_PER_MINUTE` | `5` (optional) |
| `OGD_DAILY_BUDGET` | `100` (optional) |
| `OGD_MONTHLY_BUDGET` | `1000` (optional) |

The limits are provisional application limits. Never put secrets in `VITE_` variables. After future changes to Vercel environment variables, redeploy the affected environment.

## Manual publication and deployment steps

1. Review the candidate files with `git status --short` and confirm `.env.local` is absent. Create an empty public GitHub repository when ready to publish.
2. After approving publication, run `git add .`, then inspect `git diff --cached --stat` and `git diff --cached --check`. Commit with `git commit -m "Initial Decode CIN submission"`.
3. Add the repository URL with `git remote add origin <GitHub-repository-URL>` and run `git push -u origin main`.
4. In Vercel, import the GitHub repository, verify the settings above and the three disabled flags, and approve deployment. Do not add credentials for the core-only launch.
5. Open the public URL in a signed-out browser. Check a CIN, an LLPIN, a batch, mobile layout and the unavailable-lookup notice. Verify the deployment is publicly accessible and no lookup requests occur.
6. Before any later enrichment launch, confirm OGD permissions, licensing and quotas, verify Upstash eviction and plan settings, configure server-only credentials and separately approve enabling lookup. Test deployed routing and limits under an authorized budget.

## Official references

- [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
- [Node.js functions](https://vercel.com/docs/functions/runtimes/node-js)
- [Environment variables](https://vercel.com/docs/environment-variables)
- [GitHub integration](https://vercel.com/docs/git/vercel-for-github)
