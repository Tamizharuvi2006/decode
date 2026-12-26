# Phase 4.2 — Live Redis QA

## Result

**GO for the tested Redis integration locally. NO-GO for public enrichment.** The retry passed against the configured Upstash database. Production enrichment remains disabled pending OGD permissions, provider settings and deployment verification.

## Live evidence

| Check | Result |
| --- | --- |
| Connection and authentication | Passed on retry using the configured REST credentials. No values were displayed. |
| Lua and atomic budgets | Passed. Concurrent identical lookups produced one mocked upstream call. Daily and monthly cap checks passed, including retaining the monthly cap after removing the isolated day counter. |
| Per-client rate limit | Passed, including cached requests. |
| Positive and negative caching | Passed. Verified positive TTL within 24 hours and negative TTL within 10 minutes. Forced expiration caused a new mocked lookup. |
| Lease expiry and fencing | Passed. An expired lease disappeared, a stale owner was rejected, and the current owner could save. |
| Fail-closed | Passed with a simulated Redis transport failure. A real provider outage was not induced. |
| Cleanup | All 25 tracked isolated keys were checked absent after deletion. No database-wide commands were used. |
| Government requests | Zero. All upstream responses were synthetic. |

The first probe failed before creating keys. The retry returned HTTP 200 for all 36 REST requests, with no transport failures. The fetch-to-headers median was 27 ms and maximum 148 ms. These timings exclude response-body processing and are a small sample.

The retry's conservative upper estimate was 294 Redis commands, counting each EVAL and every possible `redis.call` branch. Including the first probe, the upper estimate is 295 of the 500-command test ceiling. Provider billing was not measured. No compatibility issues were observed on the successful run.

## Offline verification

- Full suite: 168 passed, one opt-in live test skipped in the normal suite. The separate live test passed.
- Typecheck, lint and production build passed.
- `npm audit --audit-level=low` reported zero vulnerabilities.
- Scanned six built files for configured credential values and URL. No matches were found.

## Remaining blockers

- The Upstash account's Free plan and eviction setting have not been independently verified. Confirm both in the console and review provider usage metrics.
- Confirm OGD public application permissions, resource licensing and quotas before enabling enrichment. Vercel eligibility, routing and deployed behavior remain unverified.
- Keep automatic and server-side production lookup disabled until those conditions are satisfied. Static validation can be prepared for separate deployment approval.

No deployment, purchase, commit or push was performed.
