export type EntityKind = 'CIN' | 'LLPIN';
export type LookupError = 'invalid' | 'not_found' | 'unavailable' | 'timeout' | 'rate_limited' | 'budget_exhausted' | 'configuration' | 'unexpected';
export interface CompanyProfile {
  identifier: string; kind: EntityKind; name: string;
  status?: string; incorporationDate?: string; state?: string; registrar?: string;
  address?: string; industry?: string; category?: string; subcategory?: string;
  companyClass?: string; listing?: string; authorizedCapital?: string; paidUpCapital?: string;
  jurisdiction?: string; datasetUpdated?: string; retrievedAt: string;
}
export type LookupResponse = { ok: true; profile: CompanyProfile } | { ok: false; error: LookupError; retryAt?: number };
