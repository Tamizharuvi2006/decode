# Decode CIN

Decode CIN is an Indian CIN and LLPIN format checker with interactive explanations, batch validation and optional company dataset lookup. Built for the FileSure assignment with React, TypeScript and Vite.

- Check one identifier or a batch of up to 5,000.
- Explore CIN and LLPIN segments, warnings and formatting adjustments.
- Search and filter batch results and expand individual records.
- Optionally retrieve a matching company or LLP profile through a protected server endpoint.
- Use the core validator entirely in the browser without credentials.

**A valid format does not establish registration, ownership or current status.** Dataset matches may be historical. Confirm current registration with MCA.

## How it works

```mermaid
flowchart TD
  A["Enter CIN or LLPIN"] --> B["Parse input and record safe formatting adjustments"]
  B --> C["Validate locally in the browser"]
  C --> D["Show status, decoded fields and identifier anatomy"]
  D --> E{"Lookup available and explicitly selected?"}
  E -->|No| F["Keep local results"]
  E -->|Yes| G["POST selected identifier to /api/company-lookup"]
  G --> H{"Request and server configuration valid?"}
  H -->|No| I["Return a safe error response"]
  H -->|Yes| J["Redis atomic rate check and cache lookup"]
  J -->|Rate limited| K["Return friendly limit message"]
  J -->|Cache hit| L["Return cached result"]
  J -->|Cache miss| M{"Budget available and lease acquired?"}
  M -->|Budget exhausted| K
  M -->|Another request owns lease| N["Poll boundedly for cached result"]
  M -->|Yes| O["Request matching MCA dataset record from OGD"]
  O --> P["Cache positive or not-found result and release lease"]
  P --> Q["Show profile or not-found message"]
  N -->|Result found| L
  N -->|Unavailable| I
  L --> Q
  J -->|Redis failure| I
  O -->|Service failure| I

  classDef browser fill:#EDE9FE,stroke:#7C3AED,color:#312E81,stroke-width:2px
  classDef server fill:#DBEAFE,stroke:#2563EB,color:#1E3A8A,stroke-width:2px
  classDef redis fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:2px
  classDef ogd fill:#FFEDD5,stroke:#C2410C,color:#7C2D12,stroke-width:2px
  classDef decision fill:#FEF3C7,stroke:#B45309,color:#78350F,stroke-width:2px
  classDef success fill:#DCFCE7,stroke:#15803D,color:#14532D,stroke-width:2px
  classDef error fill:#FEE2E2,stroke:#B91C1C,color:#7F1D1D,stroke-width:2px
  class A,B,C,D,F browser
  class G,N server
  class J,P redis
  class O ogd
  class E,H,M decision
  class L,Q success
  class I,K error
```

The flowchart uses purple for the browser, blue for the server, teal for Redis, orange for OGD, amber for decisions, green for results and red for unavailable or limited states.

The diagram shows the optional production lookup path. The client never contacts OGD or Redis directly. When lookup is disabled, the local results still work. Bulk submissions do not automatically request profiles.

### Validation and input

The input adapter accepts whitespace, commas and newlines as separators. It records safe adjustments such as ASCII uppercasing and inserting a missing LLPIN hyphen. It does not substitute letters for digits. The engine classifies and validates identifiers and returns valid, invalid or needs-review results.

- CIN segments include listing status, industry code, state code, year, company type and registration number.
- LLPIN contains a three-letter prefix and four-digit serial. It does not encode the company name, state or incorporation year.
- The UI accepts up to 5,000 identifiers and 1,000,000 UTF-16 code units per submission. Duplicates remain visible.

### Company lookup and Redis

The browser sends only the selected identifier to the same-origin endpoint. Production lookup is manual even if the development auto-lookup flag is set. A successful response can be expanded without another request.

```mermaid
sequenceDiagram
  participant B as Browser
  participant V as Vercel Function
  participant R as Upstash Redis
  participant G as OGD dataset API
  rect rgba(124, 58, 237, 0.12)
    B->>V: Selected identifier
  end
  rect rgba(15, 118, 110, 0.12)
    V->>R: Atomic rate check, cache check and budget reservation
  end
  alt Cached record
    rect rgba(21, 128, 61, 0.12)
      R-->>V: Cached result
      V-->>B: Profile or not found
    end
  else New lookup with budget and lease
    rect rgba(194, 65, 12, 0.12)
      R-->>V: Lease granted
      V->>G: Fetch matching record
      G-->>V: Dataset response
      V->>R: Save cache and release owned lease
      V-->>B: Profile or safe status
    end
  else Limit, unavailable storage or busy lease
    rect rgba(185, 28, 28, 0.12)
      R-->>V: Limit or lease status
      V-->>B: Friendly status or bounded wait
    end
  end
```

Redis uses Lua scripts to coordinate concurrent requests. The default limits are five requests per client per minute, 100 upstream attempts per UTC day and 1,000 per UTC month. Cache hits count toward the client rate limit and do not consume the upstream budget. Failed upstream attempts count toward the budget. Positive results expire after 24 hours and not-found results after 10 minutes. A short lease deduplicates concurrent misses. Redis failures fail closed.

## Run locally

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The validator requires no environment file. For an offline lookup demonstration, start the development server with mock responses and the lookup UI enabled.

**PowerShell**

```powershell
$env:OGD_MOCK='1'
$env:VITE_COMPANY_LOOKUP_ENABLED='true'
$env:VITE_AUTO_COMPANY_LOOKUP='false'
npm run dev
```

**macOS or Linux**

```sh
OGD_MOCK=1 VITE_COMPANY_LOOKUP_ENABLED=true VITE_AUTO_COMPANY_LOOKUP=false npm run dev
```

Mock mode contains a small set of sample records. Try `U62013MH2023PTC411571` or `AAA-5960`. Stop the server and clear the shell overrides when finished.

For authorized real local lookup, create or edit `.env.local` using `.env.example` as a template. Enter the OGD key privately and set `VITE_COMPANY_LOOKUP_ENABLED=true`. Keep `OGD_MOCK` unset. The local server uses Redis when configured and otherwise uses an in-memory development budget and cache. Restart Vite after editing environment variables.

## Environment controls

| Variable | Purpose | Production default or recommendation |
| --- | --- | --- |
| `OGD_API_KEY` | Server-only OGD API key | Set privately only when lookup is approved |
| `UPSTASH_REDIS_REST_URL` | Server-only Upstash Redis REST URL | Required for production lookup |
| `UPSTASH_REDIS_REST_TOKEN` | Server-only read/write Redis token | Required for production lookup |
| `OGD_LOOKUP_ENABLED` | Enables the server lookup service | `false` |
| `VITE_COMPANY_LOOKUP_ENABLED` | Shows manual lookup controls in the browser build | `false` |
| `VITE_AUTO_COMPANY_LOOKUP` | Controls automatic single lookup in development | `false`. Production always requires a click. |
| `OGD_CLIENT_PER_MINUTE` | Per-client request limit | `5` |
| `OGD_DAILY_BUDGET` | Global daily upstream attempt budget | `100` |
| `OGD_MONTHLY_BUDGET` | Global monthly upstream attempt budget | `1000` |
| `OGD_MOCK` | Enables synthetic responses in the local Vite server | Local shell only, `1` for mocks |

The limits are application settings and do not establish the provider's quota. Invalid limits or missing production credentials prevent lookup. Never prefix a secret with `VITE_`. Those values can be embedded in the public browser build. Keep `.env.local` out of Git.

## Deploy on Vercel

1. Import the repository as a Vite project using the repository root, `npm run build` and output directory `dist`.
2. For a core-only deployment, keep all three lookup flags `false`. No credentials are needed.
3. Before enabling public lookup, confirm OGD public usage permissions, resource licensing and quotas, and verify the Upstash plan and eviction settings.
4. Once approved, add the three server-only credentials in Vercel's **Production** environment. Set `OGD_LOOKUP_ENABLED=true` and `VITE_COMPANY_LOOKUP_ENABLED=true`. Leave `VITE_AUTO_COMPANY_LOOKUP=false`.
5. Redeploy after changing environment variables. Decode a valid identifier and use **Find company name** to request its profile.

Vercel serves the Node function at `/api/company-lookup`. Its checked-in `api/company-lookup.mjs` bundle is generated from `server/company-lookup-entry.ts` and the server modules. After changing server code, run `npm run build:api` and commit the regenerated bundle with the source. Tests check bundle freshness and standalone Node ESM execution.

See [Vercel environment variables](https://vercel.com/docs/environment-variables) and [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite).

## Data sources and limitations

| Source | Use |
| --- | --- |
| [Delhi government ASI instruction manual](https://des.delhi.gov.in/sites/default/files/DES/generic_multiple_files/asi_instruction_manual_1.pdf#page=24) | CIN segment structure and company type references |
| [FIU-IND FINGate reports manual](https://www.fiuindia.gov.in/pdfs/quicklinks/User_Manual_Reports_FINGate_Portal.pdf#page=70) | Additional CIN format and type references |
| [MCA monthly bulletin](https://www.mca.gov.in/bin/dms/getdocument?mds=txTYdsRdDC%252BtNEfohyF1SQ%253D&type=open#page=23) | State abbreviation reference labels |
| [MCA LLP Form 3 guidance](https://mca.gov.in/content/dam/mca/pdf/Revised-Filing-Steps-and-FAQs-of-Form-3-LLP-20230607.pdf#page=4) | LLPIN format examples |
| [MoSPI NIC 2008](https://mospi.gov.in/sites/default/files/main_menu/national_industrial_classification/nic_2008_17apr09.pdf#page=116) | Partial industry-code labels |
| [MCA company master data on OGD India](https://data.gov.in/resource/registrars-companies-roc-wise-company-master-data) | Optional server-side dataset lookup via the [OGD API](https://api.data.gov.in/resource/4dbe5667-7b6b-41d7-82af-211562424d9a) |
| [Upstash Redis](https://upstash.com/docs/redis/overall/overview) | Cache, leases and application usage controls |

Reference maps are incomplete, especially for historical codes. A CIN does not reveal a company name, and an LLPIN does not establish jurisdiction. The OGD dataset may be historical or lack a matching record. A match does not verify current MCA registration. See [SOURCES.md](SOURCES.md) for evidence, conflicting codes and interpretation notes. Review [GODL-India](https://data.gov.in/Godl) and resource-specific conditions before public use.

## Project structure

```text
src/core/                 Parsing, classification and validation
src/data/                 Local reference maps
src/features/             Company profile UI and lookup controls
server/                   Request handling, OGD and Redis integration
api/company-lookup.mjs    Generated Vercel function bundle
scripts/build-api.mjs     Server bundle generator and freshness check
tests/                    Validation, API, Redis and runtime tests
```

## Checks

```sh
npm test
npm run typecheck
npm run lint
npm run build
npm audit
```

The normal test suite uses mocks and a Lua test harness. Live Redis testing is opt-in and requires separate authorization. The locally hosted Geist font is distributed under the [SIL Open Font License](public/fonts/Geist-LICENSE.txt).
