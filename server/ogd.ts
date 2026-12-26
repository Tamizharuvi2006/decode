import { retryAtFromHeader } from './retryAfter';
import { validateIdentifier } from '../src/core/validate';
import type { CompanyProfile, EntityKind, LookupResponse } from '../src/features/company-intelligence/types';

const ENDPOINT = 'https://api.data.gov.in/resource/4dbe5667-7b6b-41d7-82af-211562424d9a';
export interface BudgetStore {
  clientAllowed(client: string, now: number): Promise<boolean>;
  reserve(now: number): Promise<boolean>;
  clientRetryAt?(client: string): number | undefined;
  budgetRetryAt?(now: number): number | undefined;
}
export class LocalBudget implements BudgetStore {
  private clients = new Map<string, { count: number; until: number }>();
  private day = ''; private month = ''; private daily = 0; private monthly = 0;
  async clientAllowed(client: string, now: number) {
    if (this.clients.size > 10000) this.clients.clear();
    const entry = this.clients.get(client);
    if (!entry || now >= entry.until) { this.clients.set(client, { count: 1, until: now + 60000 }); return true; }
    if (entry.count >= 5) return false;
    entry.count++; return true;
  }
  clientRetryAt(client: string) { return this.clients.get(client)?.until; }
  budgetRetryAt(now: number) {
    const date = new Date(now), day = date.toISOString().slice(0,10), month = day.slice(0,7);
    const dailyReset = this.day === day && this.daily >= 100
      ? Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1) : 0;
    const monthlyReset = this.month === month && this.monthly >= 1000
      ? Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) : 0;
    return Math.max(dailyReset, monthlyReset) || undefined;
  }
  async reserve(now: number) {
    const date = new Date(now).toISOString(), day = date.slice(0,10), month = date.slice(0,7);
    if (day !== this.day) { this.day = day; this.daily = 0; }
    if (month !== this.month) { this.month = month; this.monthly = 0; }
    if (this.daily >= 100 || this.monthly >= 1000) return false;
    this.daily++; this.monthly++; return true;
  }
}
export function identifierKind(id: unknown): EntityKind | null {
  if (typeof id !== 'string' || id.length > 21 || !(/^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/.test(id) || /^[A-Z]{3}-[0-9]{4}$/.test(id))) return null;
  const r = validateIdentifier(id);
  return r.structuralValid && r.status !== 'invalid' && r.identifierType !== 'UNKNOWN' ? r.identifierType : null;
}
const clean = (v: unknown) => typeof v === 'string' && v.trim() && !/^(NA|N\/A|NULL|NOT AVAILABLE|NOT APPLICABLE|-)$/i.test(v.trim()) ? v.trim().slice(0,4000) : undefined;
export function capital(v: unknown): string | undefined {
  const s = typeof v === 'number' ? String(v) : clean(v);
  return s && /^\d{1,24}(\.\d{1,2})?$/.test(s) ? s : undefined;
}
export function normalizeRecord(body: unknown, id: string, kind: EntityKind, now: number): LookupResponse {
  if (!body || typeof body !== 'object') return { ok:false, error:'unexpected' };
  const b = body as Record<string, unknown>;
  if (b.status !== 'ok' || !Array.isArray(b.records)) return { ok:false, error:'unexpected' };
  if (!b.records.length) return { ok:false, error:'not_found' };
  if (b.records.length !== 1 || !b.records[0] || typeof b.records[0] !== 'object') return { ok:false, error:'unexpected' };
  const r = b.records[0] as Record<string,unknown>;
  if (r.CIN !== id || !clean(r.CompanyName)) return { ok:false, error:'unexpected' };
  const profile: CompanyProfile = {
    identifier:id, kind, name:clean(r.CompanyName)!, status:clean(r.CompanyStatus),
    incorporationDate:clean(r.CompanyRegistrationdate_date), state:clean(r.CompanyStateCode),
    registrar:clean(r.CompanyROCcode), address:clean(r.Registered_Office_Address),
    industry:clean(r.CompanyIndustrialClassification),
    jurisdiction:clean(r['CompanyIndian/Foreign Company']),
    datasetUpdated:clean(b.updated_date), retrievedAt:new Date(now).toISOString(),
    ...(kind === 'CIN' ? {
      category:clean(r.CompanyCategory), subcategory:clean(r.CompanySubCategory),
      companyClass:clean(r.CompanyClass), listing:clean(r.Listingstatus),
      authorizedCapital:capital(r.AuthorizedCapital), paidUpCapital:capital(r.PaidupCapital)
    } : {})
  };
  return { ok:true, profile };
}
export async function fetchOgdRecord(
  id: string, kind: EntityKind, key: string, fetcher: typeof fetch = fetch, now: () => number = Date.now,
): Promise<LookupResponse> {
  const url = new URL(ENDPOINT);
  for (const [k,v] of Object.entries({'api-key':key,format:'json',offset:'0',limit:'1','filters[CIN]':id})) url.searchParams.set(k,v);
  let response: Response;
  try {
    response = await fetcher(url, { redirect:'error', signal:AbortSignal.timeout(5000), headers:{accept:'application/json'} });
    if (response.status === 429) {
      const retryAt = retryAtFromHeader(response.headers.get('retry-after'), now());
      return { ok:false, error:'rate_limited', ...(retryAt ? { retryAt } : {}) };
    }
    if (response.status === 401 || response.status === 403) return { ok:false, error:'configuration' };
    if (!response.ok) return { ok:false, error:'unavailable' };
    const reader = response.body?.getReader();
    if (!reader) return { ok:false, error:'unexpected' };
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      size += chunk.value.length;
      if (size > 65536) { await reader.cancel(); return { ok:false, error:'unexpected' }; }
      chunks.push(chunk.value);
    }
    const data: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const result = normalizeRecord(data,id,kind,now());
    return result;
  } catch (e) {
    return { ok:false, error:e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'timeout' : 'unavailable' };
  }
}

export interface ServiceOptions {
  key?: string; budget?: BudgetStore; fetcher?: typeof fetch; now?: () => number;
}
export function createOgdService(options: ServiceOptions) {
  const cache = new Map<string,{ until:number; result:LookupResponse }>();
  const inflight = new Map<string,Promise<LookupResponse>>();
  const now = options.now ?? Date.now;
  return async (id: string, client: string): Promise<LookupResponse> => {
    const kind = identifierKind(id);
    if (!kind) return { ok:false, error:'invalid' };
    if (!options.key || !options.budget) return { ok:false, error:'configuration' };
    try {
      if (!await options.budget.clientAllowed(client, now())) {
        const retryAt = options.budget.clientRetryAt?.(client);
        return { ok:false, error:'rate_limited', ...(retryAt && retryAt > now() ? { retryAt } : {}) };
      }
      const hit = cache.get(id);
      if (hit && hit.until > now()) return hit.result;
      const pending = inflight.get(id);
      if (pending) return pending;
      const work = (async (): Promise<LookupResponse> => {
        if (!await options.budget!.reserve(now())) {
          const retryAt = options.budget!.budgetRetryAt?.(now());
          return { ok:false, error:'budget_exhausted', ...(retryAt && retryAt > now() ? { retryAt } : {}) };
        }
        const result = await fetchOgdRecord(id, kind, options.key!, options.fetcher, now);
        if (result.ok || result.error === 'not_found') {
          if (cache.size >= 500) cache.delete(cache.keys().next().value!);
          cache.set(id, { result, until: now() + (result.ok ? 86400000 : 600000) });
        }
        return result;
      })();
      inflight.set(id, work);
      try { return await work; } finally { inflight.delete(id); }
    } catch { return { ok:false, error:'unavailable' }; }
  };
}
