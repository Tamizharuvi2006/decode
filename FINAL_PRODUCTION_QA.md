# Phase 4.5 — Final production QA

## Verdict

**Core validator passes public smoke checks. Company enrichment is not verified and the deployed function is failing.** Do not describe live company retrieval or production Redis protection as operational until the function is repaired and retested.

## Public checks

| Check | Actual result |
| --- | --- |
| Public site | HTTP 200 without authentication. The root page loaded in a fresh Chromium context. |
| CIN and LLPIN | Both sample identifiers displayed valid format results. |
| Bulk validation | Two identifiers decoded locally. No API requests were observed. |
| Responsive layout | Inspected 1440px, 390px and 320px. No horizontal overflow was detected. Desktop and 390px screenshots were visually reviewed. |
| Browser errors | Zero page errors and zero console errors during the passive checks. No external requests were observed. |
| Lookup controls | The public UI displayed the disabled-lookup notice and no lookup button. Single submissions made no lookup requests. |
| Company name and full profile | **Failed to verify.** One direct CIN POST returned HTTP 500 with `FUNCTION_INVOCATION_FAILED` and no JSON profile. A subsequent GET without an identifier also returned the same Vercel error. |
| Production Redis cache and budgets | **Unverified.** The function failure prevented end-to-end verification. The successful isolated Redis test remains historical evidence in `PHASE4_2_LIVE_REDIS_QA.md`. |
| Friendly limit messages | Passed in a local production-build browser test using intercepted responses for rate limiting, budget exhaustion and service unavailability. Each showed the expected message and validation reassurance. |
| Credential exposure | Scanned public HTML, JavaScript and CSS against locally configured credential values and common private-key/token patterns. No matches were detected. This cannot establish whether unrelated secrets exist elsewhere. |

One live lookup POST and one identifier-free GET were made. No direct government requests were made by the QA client. The number of upstream government requests, if any, cannot be determined from the failed function response. No other live lookup was attempted.

## Deployment revision

GitHub `main` is `6164bc17e1dff28d718fb58353aa3ec30d519ad4`. GitHub reports a successful Vercel status on that commit. The public CSS matched the local build, while the JavaScript asset differed. The public response did not expose a commit header, so the exact alias-to-commit mapping remains unconfirmed. Confirm it in the Vercel deployment details.

## Local supporting checks

- The offline suite passed 169 tests; the opt-in live Redis test was skipped. No Redis or OGD calls were made by the local checks.
- A local handler smoke check with enrichment disabled returned 405 for GET and 503 with a configuration response for a valid POST. It used an outbound-fetch guard.
- The public 500 differs from this local behavior. Its root cause requires Vercel runtime logs.

## Remaining actions

1. Open Vercel Runtime Logs and filter `/api/company-lookup` for status 500. Inspect the first error for `FUNCTION_INVOCATION_FAILED`. Check the deployed revision and function build configuration. See [Vercel troubleshooting](https://vercel.com/docs/errors/function_invocation_failed).
2. Keep `OGD_LOOKUP_ENABLED=false`, `VITE_AUTO_COMPANY_LOOKUP=false` and `VITE_COMPANY_LOOKUP_ENABLED=false` until OGD public usage permissions, resource licensing and quotas are confirmed. Redeploy after changing environment settings. The current UI appears disabled, but the failing endpoint cannot confirm its server-side setting.
3. Once repaired and authorized, verify a bounded lookup and cache/budget behavior against the intended production environment. Avoid unnecessary upstream requests.
4. Complete the authentic AI conversation exports, share links and demo video before submission.

No application features, design, deployment settings or remote repository contents were changed during this verification.

## Follow-up — local fix

The Vercel dashboard confirmed the production alias points to commit `6164bc17e1dff28d718fb58353aa3ec30d519ad4`. Runtime logs showed `ERR_MODULE_NOT_FOUND` for the extensionless `server/handler` import from the function entry point.

The local fix bundles the server source into a self-contained `api/company-lookup.mjs` for Node ESM. The build regenerates it, and tests check bundle freshness and standalone execution with disabled and mocked enabled lookup. No real Redis or OGD requests were used for these tests.

The project environment settings page did not list the OGD, Upstash or lookup-control variable names. The UI defaults to disabled when `VITE_COMPANY_LOOKUP_ENABLED` is unset. The local fix has not been deployed. Public enrichment remains disabled pending OGD permission and quota confirmation and private configuration of server credentials.

To apply the runtime fix, publish the local changes and allow Vercel to redeploy. Keep lookup flags disabled initially. Once approved, configure server-only credentials privately, set `OGD_LOOKUP_ENABLED=true` and `VITE_COMPANY_LOOKUP_ENABLED=true` for Production, leave automatic lookup disabled, and redeploy. Verify the function after deployment.
