import type { LookupError } from './types';

export function automaticLookupEnabled(value: string | undefined, development: boolean) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return development;
}

export function companyLookupEnabled(value: string | undefined, development: boolean) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return development;
}

// Build-time UI gate. The server independently controls access to enrichment.
export const companyLookupAvailable = companyLookupEnabled(
  import.meta.env.VITE_COMPANY_LOOKUP_ENABLED,
  import.meta.env.DEV,
);

// Production submissions always require an explicit lookup action.
export const autoCompanyLookup = companyLookupAvailable && import.meta.env.DEV && automaticLookupEnabled(
  import.meta.env.VITE_AUTO_COMPANY_LOOKUP,
  true,
);

export const lookupMessages: Record<LookupError, string> = {
  invalid: 'This identifier cannot be looked up.',
  not_found: 'Company name unavailable in dataset.',
  unavailable: 'Company details are temporarily unavailable. Please try again later.',
  timeout: 'Company details are temporarily unavailable. Please try again later.',
  rate_limited: 'Company lookup temporarily limited. Please check back shortly.',
  budget_exhausted: 'Company lookup is temporarily paused. Please check back later.',
  configuration: 'Company details are temporarily unavailable. Please try again later.',
  unexpected: 'Company details are temporarily unavailable. Please try again later.',
};

export function remainingSeconds(retryAt: unknown, now: number) {
  if (typeof retryAt !== 'number' || !Number.isFinite(retryAt) || retryAt <= now || retryAt - now > 32 * 86400000) return 0;
  return Math.ceil((retryAt - now) / 1000);
}

export function formatCountdown(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const parts = [days ? days + 'd' : '', hours ? hours + 'h' : '', minutes ? minutes + 'm' : '', seconds % 60 + 's'];
  return parts.filter(Boolean).join(' ');
}
