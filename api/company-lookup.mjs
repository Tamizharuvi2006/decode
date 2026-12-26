// server/retryAfter.ts
function retryAtFromHeader(value, now) {
  if (!value) return void 0;
  const trimmed = value.trim();
  const at = /^\d+$/.test(trimmed) ? now + Number(trimmed) * 1e3 : /^[A-Za-z]{3}, /.test(trimmed) ? Date.parse(trimmed) : NaN;
  return Number.isFinite(at) && at > now && at - now <= 864e5 ? at : void 0;
}

// src/core/constants.ts
var CIN_REGEX = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;
var LLPIN_REGEX = /^[A-Z]{3}-[0-9]{4}$/;
var LISTING_STATUS = { L: "Listed", U: "Unlisted" };

// src/core/normalize.ts
function normalizeIdentifier(input) {
  return input.trim().replace(/[a-z]/g, (letter) => letter.toUpperCase());
}

// src/core/classify.ts
function classifyIdentifier(input) {
  const value = normalizeIdentifier(input);
  if (CIN_REGEX.test(value)) return "CIN";
  if (LLPIN_REGEX.test(value)) return "LLPIN";
  if (value.length === 21) {
    const fields = [
      /^[LU]$/.test(value.slice(0, 1)),
      /^[0-9]{5}$/.test(value.slice(1, 6)),
      /^[A-Z]{2}$/.test(value.slice(6, 8)),
      /^[0-9]{4}$/.test(value.slice(8, 12)),
      /^[A-Z]{3}$/.test(value.slice(12, 15)),
      /^[0-9]{6}$/.test(value.slice(15))
    ];
    if (fields.filter(Boolean).length >= 4) return "CIN";
  }
  if (/^[LU][0-9]{5}/.test(value) && value.length >= 16 && value.length <= 26) return "CIN";
  if (/^[^\s-]{1,5}-/.test(value) && value.length <= 12) {
    const separator = value.indexOf("-");
    const serial = value.slice(separator + 1);
    if (/[0-9]/.test(serial) || separator === 3 && serial.length === 4) return "LLPIN";
  }
  if (/^[A-Z0-9]{3}[^A-Z0-9][0-9]{4}$/.test(value)) return "LLPIN";
  if (/^[A-Z]{3}[0-9]{4}$/.test(value)) return "LLPIN";
  return "UNKNOWN";
}

// src/data/companyTypes.ts
var COMPANY_TYPES = {
  PTC: "Private limited company",
  PLC: "Public limited company",
  OPC: "One person company",
  GOI: "Central government company",
  SGC: "State government company",
  FTC: "Private limited subsidiary of a foreign company",
  ULL: "Public company with unlimited liability",
  ULT: "Private company with unlimited liability",
  GAP: "Public guarantee and association company",
  GAT: "Private guarantee and association company",
  NPL: "Not-for-profit licensed company"
};

// src/data/industryCodes.ts
var INDUSTRY_CODES = {
  "62011": "Writing, modifying and testing computer programs for a particular client",
  "62012": "Web-page designing",
  "62013": "Software support and maintenance",
  "62020": "Computer consultancy and computer facilities management activities"
};

// src/data/stateCodes.ts
var STATE_CODES = {
  AP: "Andhra Pradesh",
  AR: "Arunachal Pradesh",
  AS: "Assam",
  BR: "Bihar",
  CG: "Chhattisgarh",
  GA: "Goa",
  GJ: "Gujarat",
  HR: "Haryana",
  HP: "Himachal Pradesh",
  JK: "Jammu and Kashmir",
  JH: "Jharkhand",
  KA: "Karnataka",
  KL: "Kerala",
  MP: "Madhya Pradesh",
  MH: "Maharashtra",
  MN: "Manipur",
  ML: "Meghalaya",
  MZ: "Mizoram",
  NL: "Nagaland",
  OD: "Odisha",
  PB: "Punjab",
  RJ: "Rajasthan",
  SK: "Sikkim",
  TN: "Tamil Nadu",
  TR: "Tripura",
  UK: "Uttarakhand",
  UP: "Uttar Pradesh",
  WB: "West Bengal",
  AN: "Andaman and Nicobar Islands",
  CH: "Chandigarh",
  DH: "Dadra and Nagar Haveli",
  DD: "Daman and Diu",
  DL: "Delhi",
  LD: "Lakshadweep",
  PY: "Puducherry",
  LA: "Leh and Ladakh",
  TS: "Telangana",
  TG: "Telangana (historical code)",
  OR: "Odisha (historical code)"
};

// src/core/issues.ts
function issue(code, field, message, severity = "error", expected, actual) {
  return { code, field, message, severity, expected, actual };
}
function resultFor(input, identifierType) {
  return {
    originalInput: input,
    normalizedInput: normalizeIdentifier(input),
    identifierType,
    status: "invalid",
    structuralValid: false,
    decoded: null,
    errors: [],
    warnings: [],
    registryVerification: "not_checked"
  };
}
function finish(result) {
  result.status = result.errors.length ? "invalid" : result.warnings.length ? "uncertain" : "valid";
  return result;
}

// src/core/cin.ts
function validateCIN(input, context = {}) {
  const result = resultFor(input, "CIN");
  const value = result.normalizedInput;
  const add = (code, field, message, expected, actual) => {
    result.errors.push(issue(code, field, message, "error", expected, actual));
  };
  if (value.length !== 21) {
    add(
      "INVALID_LENGTH",
      "identifier",
      "A CIN must contain exactly 21 characters.",
      "21",
      String(value.length)
    );
    return finish(result);
  }
  if (/[^A-Z0-9]/.test(value)) {
    add("INVALID_CHARACTER", "identifier", "A CIN may contain only ASCII letters and digits.");
  }
  const listing = value.slice(0, 1);
  const industryCode = value.slice(1, 6);
  const stateCode = value.slice(6, 8);
  const yearText = value.slice(8, 12);
  const companyTypeCode = value.slice(12, 15);
  const registrationNumber = value.slice(15, 21);
  if (!/^[LU]$/.test(listing)) {
    add(
      "INVALID_LISTING_STATUS",
      "listingStatus",
      "The first character must be L or U.",
      "L or U",
      listing
    );
  }
  if (!/^[0-9]{5}$/.test(industryCode)) {
    add(
      "INVALID_INDUSTRY_CODE_FORMAT",
      "industryCode",
      "The industry code must contain five digits.",
      "5 digits",
      industryCode
    );
  }
  if (!/^[A-Z]{2}$/.test(stateCode)) {
    add(
      "INVALID_STATE_CODE_FORMAT",
      "stateCode",
      "The state code must contain two letters.",
      "2 letters",
      stateCode
    );
  }
  if (!/^[0-9]{4}$/.test(yearText)) {
    add(
      "INVALID_YEAR_FORMAT",
      "incorporationYear",
      "The incorporation year must contain four digits.",
      "4 digits",
      yearText
    );
  }
  if (!/^[A-Z]{3}$/.test(companyTypeCode)) {
    add(
      "INVALID_COMPANY_TYPE_FORMAT",
      "companyType",
      "The company type must contain three letters.",
      "3 letters",
      companyTypeCode
    );
  }
  if (!/^[0-9]{6}$/.test(registrationNumber)) {
    add(
      "INVALID_REGISTRATION_NUMBER_FORMAT",
      "registrationNumber",
      "The registration number must contain six digits.",
      "6 digits",
      registrationNumber
    );
  }
  result.structuralValid = CIN_REGEX.test(value);
  if (!result.structuralValid) return finish(result);
  const year = Number(yearText);
  const currentYear = context.currentYear ?? (/* @__PURE__ */ new Date()).getUTCFullYear();
  if (year === 0) {
    add(
      "INVALID_INCORPORATION_YEAR",
      "incorporationYear",
      "The calendar year must be greater than zero.",
      void 0,
      yearText
    );
  } else if (year > currentYear) {
    add(
      "FUTURE_INCORPORATION_YEAR",
      "incorporationYear",
      "The incorporation year cannot be in the future.",
      String(currentYear),
      yearText
    );
  }
  const stateName = Object.hasOwn(STATE_CODES, stateCode) ? STATE_CODES[stateCode] : null;
  const companyTypeDescription = companyTypeCode !== "FLC" && Object.hasOwn(COMPANY_TYPES, companyTypeCode) ? COMPANY_TYPES[companyTypeCode] : null;
  const industryDescription = year >= 2008 && Object.hasOwn(INDUSTRY_CODES, industryCode) ? INDUSTRY_CODES[industryCode] : null;
  if (!stateName) {
    result.warnings.push(
      issue(
        "UNKNOWN_STATE_CODE",
        "stateCode",
        "This state code is not in the local reference list.",
        "warning",
        void 0,
        stateCode
      )
    );
  }
  if (!companyTypeDescription && companyTypeCode !== "FLC") {
    result.warnings.push(
      issue(
        "UNKNOWN_COMPANY_TYPE",
        "companyType",
        "This company type is not in the local reference list.",
        "warning",
        void 0,
        companyTypeCode
      )
    );
  }
  if (companyTypeCode === "FLC") {
    result.warnings.push(
      issue(
        "AMBIGUOUS_COMPANY_TYPE",
        "companyType",
        "Government manuals describe FLC differently. Confirm the company type with MCA.",
        "warning"
      )
    );
  }
  result.decoded = {
    kind: "CIN",
    entityType: "Company",
    listingStatus: LISTING_STATUS[listing],
    industryCode,
    industryDescription,
    industryCodeScheme: industryDescription ? "NIC 2008 reference" : null,
    stateCode,
    stateName,
    incorporationYear: year,
    companyTypeCode,
    companyTypeDescription,
    registrationNumber
  };
  return finish(result);
}

// src/core/llpin.ts
function validateLLPIN(input) {
  const result = resultFor(input, "LLPIN");
  const value = result.normalizedInput;
  const add = (code, field, message, expected, actual) => {
    result.errors.push(issue(code, field, message, "error", expected, actual));
  };
  if (value.length !== 8) {
    add(
      "INVALID_LENGTH",
      "identifier",
      "An LLPIN must contain exactly eight characters.",
      "8",
      String(value.length)
    );
  }
  if (/[^A-Z0-9-]/.test(value)) {
    add(
      "INVALID_CHARACTER",
      "identifier",
      "An LLPIN may contain only ASCII letters, digits and a hyphen."
    );
  }
  if (value.length === 8) {
    if (!/^[A-Z]{3}$/.test(value.slice(0, 3))) {
      add(
        "INVALID_LLPIN_PREFIX",
        "prefix",
        "The LLPIN prefix must contain three letters.",
        "3 letters",
        value.slice(0, 3)
      );
    }
    if (value[3] !== "-") {
      add(
        "INVALID_LLPIN_SEPARATOR",
        "separator",
        "A hyphen must follow the LLPIN prefix.",
        "-",
        value[3]
      );
    } else if (!/^[0-9]{4}$/.test(value.slice(4))) {
      add(
        "INVALID_LLPIN_SERIAL",
        "serialNumber",
        "The LLPIN serial must contain four digits.",
        "4 digits",
        value.slice(4)
      );
    }
  } else if (/^[A-Z]{3}[0-9]{4}$/.test(value)) {
    add("INVALID_LLPIN_SEPARATOR", "separator", "A hyphen must follow the LLPIN prefix.", "-", "");
  } else if (value.length <= 12 && value.includes("-")) {
    const parts = value.split("-");
    if (parts.length !== 2) {
      add("INVALID_LLPIN_SEPARATOR", "separator", "An LLPIN must contain one hyphen.");
    } else {
      if (!/^[A-Z]{3}$/.test(parts[0])) {
        add("INVALID_LLPIN_PREFIX", "prefix", "The LLPIN prefix must contain three letters.");
      }
      if (!/^[0-9]{4}$/.test(parts[1])) {
        add("INVALID_LLPIN_SERIAL", "serialNumber", "The LLPIN serial must contain four digits.");
      }
    }
  }
  result.structuralValid = LLPIN_REGEX.test(value);
  if (result.structuralValid) {
    result.decoded = {
      kind: "LLPIN",
      entityType: "Limited Liability Partnership",
      jurisdiction: "not_determined",
      prefix: value.slice(0, 3),
      serialNumber: value.slice(4),
      state: null,
      incorporationYear: null,
      industry: null,
      companyName: null,
      listingStatus: "not_applicable"
    };
  }
  return finish(result);
}

// src/core/validate.ts
function validateIdentifier(input, context = {}) {
  const type = classifyIdentifier(input);
  if (type === "CIN") return validateCIN(input, context);
  if (type === "LLPIN") return validateLLPIN(input);
  const result = resultFor(input, "UNKNOWN");
  result.errors.push(
    result.normalizedInput ? issue(
      "UNRECOGNIZED_IDENTIFIER",
      "identifier",
      "The input does not match a recognisable CIN or LLPIN shape."
    ) : issue("EMPTY_INPUT", "identifier", "Enter a CIN or LLPIN.")
  );
  return finish(result);
}

// server/ogd.ts
var ENDPOINT = "https://api.data.gov.in/resource/4dbe5667-7b6b-41d7-82af-211562424d9a";
function identifierKind(id) {
  if (typeof id !== "string" || id.length > 21 || !(/^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/.test(id) || /^[A-Z]{3}-[0-9]{4}$/.test(id))) return null;
  const r = validateIdentifier(id);
  return r.structuralValid && r.status !== "invalid" && r.identifierType !== "UNKNOWN" ? r.identifierType : null;
}
var clean = (v) => typeof v === "string" && v.trim() && !/^(NA|N\/A|NULL|NOT AVAILABLE|NOT APPLICABLE|-)$/i.test(v.trim()) ? v.trim().slice(0, 4e3) : void 0;
function capital(v) {
  const s = typeof v === "number" ? String(v) : clean(v);
  return s && /^\d{1,24}(\.\d{1,2})?$/.test(s) ? s : void 0;
}
function normalizeRecord(body, id, kind, now) {
  if (!body || typeof body !== "object") return { ok: false, error: "unexpected" };
  const b = body;
  if (b.status !== "ok" || !Array.isArray(b.records)) return { ok: false, error: "unexpected" };
  if (!b.records.length) return { ok: false, error: "not_found" };
  if (b.records.length !== 1 || !b.records[0] || typeof b.records[0] !== "object") return { ok: false, error: "unexpected" };
  const r = b.records[0];
  if (r.CIN !== id || !clean(r.CompanyName)) return { ok: false, error: "unexpected" };
  const profile = {
    identifier: id,
    kind,
    name: clean(r.CompanyName),
    status: clean(r.CompanyStatus),
    incorporationDate: clean(r.CompanyRegistrationdate_date),
    state: clean(r.CompanyStateCode),
    registrar: clean(r.CompanyROCcode),
    address: clean(r.Registered_Office_Address),
    industry: clean(r.CompanyIndustrialClassification),
    jurisdiction: clean(r["CompanyIndian/Foreign Company"]),
    datasetUpdated: clean(b.updated_date),
    retrievedAt: new Date(now).toISOString(),
    ...kind === "CIN" ? {
      category: clean(r.CompanyCategory),
      subcategory: clean(r.CompanySubCategory),
      companyClass: clean(r.CompanyClass),
      listing: clean(r.Listingstatus),
      authorizedCapital: capital(r.AuthorizedCapital),
      paidUpCapital: capital(r.PaidupCapital)
    } : {}
  };
  return { ok: true, profile };
}
async function fetchOgdRecord(id, kind, key, fetcher = fetch, now = Date.now) {
  const url = new URL(ENDPOINT);
  for (const [k, v] of Object.entries({ "api-key": key, format: "json", offset: "0", limit: "1", "filters[CIN]": id })) url.searchParams.set(k, v);
  let response;
  try {
    response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(5e3), headers: { accept: "application/json" } });
    if (response.status === 429) {
      const retryAt = retryAtFromHeader(response.headers.get("retry-after"), now());
      return { ok: false, error: "rate_limited", ...retryAt ? { retryAt } : {} };
    }
    if (response.status === 401 || response.status === 403) return { ok: false, error: "configuration" };
    if (!response.ok) return { ok: false, error: "unavailable" };
    const reader = response.body?.getReader();
    if (!reader) return { ok: false, error: "unexpected" };
    const chunks = [];
    let size = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.length;
      if (size > 65536) {
        await reader.cancel();
        return { ok: false, error: "unexpected" };
      }
      chunks.push(chunk.value);
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const result = normalizeRecord(data, id, kind, now());
    return result;
  } catch (e) {
    return { ok: false, error: e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError") ? "timeout" : "unavailable" };
  }
}
function createOgdService(options) {
  const cache = /* @__PURE__ */ new Map();
  const inflight = /* @__PURE__ */ new Map();
  const now = options.now ?? Date.now;
  return async (id, client) => {
    const kind = identifierKind(id);
    if (!kind) return { ok: false, error: "invalid" };
    if (!options.key || !options.budget) return { ok: false, error: "configuration" };
    try {
      if (!await options.budget.clientAllowed(client, now())) {
        const retryAt = options.budget.clientRetryAt?.(client);
        return { ok: false, error: "rate_limited", ...retryAt && retryAt > now() ? { retryAt } : {} };
      }
      const hit = cache.get(id);
      if (hit && hit.until > now()) return hit.result;
      const pending = inflight.get(id);
      if (pending) return pending;
      const work = (async () => {
        if (!await options.budget.reserve(now())) {
          const retryAt = options.budget.budgetRetryAt?.(now());
          return { ok: false, error: "budget_exhausted", ...retryAt && retryAt > now() ? { retryAt } : {} };
        }
        const result = await fetchOgdRecord(id, kind, options.key, options.fetcher, now);
        if (result.ok || result.error === "not_found") {
          if (cache.size >= 500) cache.delete(cache.keys().next().value);
          cache.set(id, { result, until: now() + (result.ok ? 864e5 : 6e5) });
        }
        return result;
      })();
      inflight.set(id, work);
      try {
        return await work;
      } finally {
        inflight.delete(id);
      }
    } catch {
      return { ok: false, error: "unavailable" };
    }
  };
}

// server/handler.ts
function createHandler(service, options = {}) {
  return async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
      res.end(JSON.stringify(body));
    };
    if (req.method !== "POST") return send(405, { ok: false, error: "invalid" });
    const origin = req.headers.origin;
    try {
      if (origin && new URL(origin).host !== req.headers.host) return send(403, { ok: false, error: "invalid" });
      if (!req.headers["content-type"]?.toLowerCase().startsWith("application/json")) return send(415, { ok: false, error: "invalid" });
      if (Number(req.headers["content-length"] ?? 0) > 256) return send(413, { ok: false, error: "invalid" });
      let text = "";
      for await (const part of req) {
        text += String(part);
        if (Buffer.byteLength(text) > 256) return send(413, { ok: false, error: "invalid" });
      }
      const body = JSON.parse(text);
      if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 1 || !("identifier" in body) || typeof body.identifier !== "string") return send(400, { ok: false, error: "invalid" });
      const client = options.clientAddress ? options.clientAddress(req) : req.socket.remoteAddress ?? "unknown";
      if (!client) return send(503, { ok: false, error: "unavailable" });
      const result = await service(body.identifier, client);
      const codes = { invalid: 400, not_found: 200, unavailable: 503, timeout: 504, rate_limited: 429, budget_exhausted: 429, configuration: 503, unexpected: 502 };
      return send(result.ok ? 200 : codes[result.error], result);
    } catch {
      return send(400, { ok: false, error: "invalid" });
    }
  };
}

// server/production.ts
import { isIP } from "node:net";

// server/upstash.ts
import { createHash, createHmac, randomUUID } from "node:crypto";
var DEFAULT_LIMITS = { clientPerMinute: 5, daily: 100, monthly: 1e3 };
function parseLimits(env) {
  const read = (name, fallback) => {
    const value = env[name];
    if (value === void 0 || value === "") return fallback;
    if (!/^[1-9]\d{0,5}$/.test(value)) return NaN;
    return Number(value);
  };
  const limits = {
    clientPerMinute: read("OGD_CLIENT_PER_MINUTE", 5),
    daily: read("OGD_DAILY_BUDGET", 100),
    monthly: read("OGD_MONTHLY_BUDGET", 1e3)
  };
  return Object.values(limits).every(Number.isSafeInteger) ? limits : void 0;
}
var ACQUIRE = `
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
var FINISH = `
if redis.call('GET', KEYS[2]) ~= ARGV[1] then return 0 end
if ARGV[2] ~= '' then redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3]) end
redis.call('DEL', KEYS[2])
return 1
`;
var POLL = `
local cached = redis.call('GET', KEYS[1])
if cached then return {'hit', cached} end
if redis.call('GET', KEYS[2]) then return {'busy'} end
return {'gone'}
`;
var UpstashRest = class {
  constructor(url, token, fetcher = fetch) {
    this.fetcher = fetcher;
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error("Invalid Redis configuration");
    }
    if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".upstash.io") || parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash || parsed.pathname !== "/" || !token.trim()) throw new Error("Invalid Redis configuration");
    this.url = parsed.origin;
    this.token = token;
  }
  fetcher;
  url;
  token;
  async eval(script, keys, args) {
    try {
      const response = await this.fetcher(this.url, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(2500),
        headers: { authorization: "Bearer " + this.token, "content-type": "application/json" },
        body: JSON.stringify(["EVAL", script, keys.length, ...keys, ...args])
      });
      if (!response.ok) throw new Error();
      const reader = response.body?.getReader();
      if (!reader) throw new Error();
      const chunks = [];
      let size = 0;
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        if (size > 131072) {
          await reader.cancel();
          throw new Error();
        }
        chunks.push(part.value);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!body || typeof body !== "object" || !("result" in body) || "error" in body) throw new Error();
      return body.result;
    } catch {
      throw new Error("Redis unavailable");
    }
  }
};
function cachedResult(value, id) {
  if (typeof value !== "string") return void 0;
  try {
    const parsed = JSON.parse(value);
    if (parsed?.ok === false && parsed.error === "not_found") return parsed;
    if (parsed?.ok === true && parsed.profile?.identifier === id && parsed.profile.kind === identifierKind(id) && typeof parsed.profile.name === "string" && parsed.profile.name.trim()) return parsed;
  } catch {
  }
  return void 0;
}
function createDistributedOgdService(options) {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const limits = options.limits ?? DEFAULT_LIMITS;
  const namespace = options.namespace ?? "filesure:ogd:v1";
  if (!/^[a-zA-Z0-9:_-]{1,100}$/.test(namespace) || !Object.values(limits).every((n) => Number.isSafeInteger(n) && n > 0 && n <= 999999)) {
    return async () => ({ ok: false, error: "configuration" });
  }
  const prefix = "{" + namespace + "}:";
  const unavailable = { ok: false, error: "unavailable" };
  return async (id, client) => {
    const kind = identifierKind(id);
    if (!kind) return { ok: false, error: "invalid" };
    if (!options.key || !options.clientHashSecret || !client) return { ok: false, error: "configuration" };
    try {
      const time = now();
      const date = new Date(time);
      const day = date.toISOString().slice(0, 10);
      const month = day.slice(0, 7);
      const dayEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
      const monthEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
      const idHash = createHash("sha256").update(id).digest("hex");
      const clientHash = createHmac("sha256", options.clientHashSecret).update(client).digest("hex");
      const keys = [
        prefix + "cache:" + idHash,
        prefix + "lock:" + idHash,
        prefix + "client:" + clientHash,
        prefix + "day:" + day,
        prefix + "month:" + month
      ];
      const owner = randomUUID();
      const reply = await options.redis.eval(ACQUIRE, keys, [
        Math.floor(time / 864e5),
        limits.clientPerMinute,
        limits.daily,
        limits.monthly,
        dayEnd,
        monthEnd,
        owner
      ]);
      if (!Array.isArray(reply)) return unavailable;
      if (reply[0] === "hit") return cachedResult(reply[1], id) ?? unavailable;
      if (reply[0] === "rate" || reply[0] === "budget") {
        const retryAt = Number(reply[1]);
        return {
          ok: false,
          error: reply[0] === "rate" ? "rate_limited" : "budget_exhausted",
          ...Number.isFinite(retryAt) && retryAt > time ? { retryAt } : {}
        };
      }
      if (reply[0] === "busy") {
        for (const delay of [200, 400, 800, 1200, 1600, 2e3]) {
          await sleep(delay);
          const polled = await options.redis.eval(POLL, keys.slice(0, 2), []);
          if (!Array.isArray(polled)) return unavailable;
          if (polled[0] === "hit") return cachedResult(polled[1], id) ?? unavailable;
          if (polled[0] !== "busy") return unavailable;
        }
        return unavailable;
      }
      if (reply[0] !== "owner") return unavailable;
      const result = await fetchOgdRecord(id, kind, options.key, options.fetcher, now);
      const cacheable = result.ok || result.error === "not_found";
      const saved = await options.redis.eval(FINISH, keys.slice(0, 2), [
        owner,
        cacheable ? JSON.stringify(result) : "",
        result.ok ? 864e5 : 6e5
      ]);
      return saved === 1 ? result : unavailable;
    } catch {
      return unavailable;
    }
  };
}

// server/production.ts
function createRedisLookup(env, fetcher) {
  const fallback = createOgdService({});
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  const key = env.OGD_API_KEY;
  const limits = parseLimits(env);
  if (!url || !token || !key || !limits) return fallback;
  try {
    return createDistributedOgdService({
      redis: new UpstashRest(url, token),
      key,
      clientHashSecret: token,
      limits,
      fetcher
    });
  } catch {
    return fallback;
  }
}
function createProductionLookup(env) {
  return env.OGD_LOOKUP_ENABLED === "true" ? createRedisLookup(env) : createOgdService({});
}
function vercelClientAddress(req) {
  if (process.env.VERCEL !== "1") return void 0;
  const forwarded = req.headers["x-forwarded-for"];
  return typeof forwarded === "string" && isIP(forwarded.trim()) ? forwarded.trim() : void 0;
}

// server/company-lookup-entry.ts
var company_lookup_entry_default = createHandler(createProductionLookup(process.env), { clientAddress: vercelClientAddress });
export {
  company_lookup_entry_default as default
};
