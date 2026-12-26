import { describe, expect, it, vi } from 'vitest';
import { automaticLookupEnabled, companyLookupEnabled, formatCountdown, lookupMessages, remainingSeconds } from '../src/features/company-intelligence/lookupPolicy';
import { retryAtFromHeader } from '../server/retryAfter';
import { createOgdService, LocalBudget } from '../server/ogd';

const id = 'U62013MH2023PTC411571';
describe('company lookup availability', () => {
  it('defaults the production lookup controls to disabled', () => {
    expect(companyLookupEnabled(undefined, false)).toBe(false);
    expect(companyLookupEnabled('false', false)).toBe(false);
    expect(companyLookupEnabled('true', false)).toBe(true);
    expect(companyLookupEnabled(undefined, true)).toBe(true);
    expect(companyLookupEnabled('false', true)).toBe(false);
  });
  it('enables automatic lookup by default only in development', () => {
    expect(automaticLookupEnabled(undefined, true)).toBe(true);
    expect(automaticLookupEnabled(undefined, false)).toBe(false);
    expect(automaticLookupEnabled('false', true)).toBe(false);
    expect(automaticLookupEnabled('true', false)).toBe(true);
  });
  it('provides distinct friendly messages without claiming a cause for outages', () => {
    expect(lookupMessages.rate_limited).toBe('Company lookup temporarily limited. Please check back shortly.');
    expect(lookupMessages.budget_exhausted).toBe('Company lookup is temporarily paused. Please check back later.');
    expect(lookupMessages.unavailable).toBe('Company details are temporarily unavailable. Please try again later.');
    expect(lookupMessages.not_found).toBe('Company name unavailable in dataset.');
  });
  it('shows a countdown only for a valid future retry time', () => {
    expect(remainingSeconds(2501, 1000)).toBe(2);
    for (const value of [undefined, NaN, Infinity, 1000, 999, 2764801001]) {
      expect(remainingSeconds(value, 1000)).toBe(0);
    }
  });
  it('formats longer cooldowns without inventing a retry time', () => {
    expect(formatCountdown(90061)).toBe('1d 1h 1m 1s');
    expect(formatCountdown(8)).toBe('8s');
  });
  it('reports the actual UTC daily and monthly budget reset', async () => {
    const budget = new LocalBudget();
    const start = Date.UTC(2026, 0, 1);
    for (let day = 0; day < 10; day++) {
      const time = start + day * 86400000;
      for (let i = 0; i < 100; i++) expect(await budget.reserve(time)).toBe(true);
      expect(await budget.reserve(time)).toBe(false);
      expect(budget.budgetRetryAt(time)).toBe(day === 9 ? Date.UTC(2026, 1, 1) : time + 86400000);
    }
    expect(await budget.reserve(Date.UTC(2026, 1, 1))).toBe(true);
  });
  it('accepts explicit bounded Retry-After values', () => {
    expect(retryAtFromHeader('30', 1000)).toBe(31000);
    expect(retryAtFromHeader('Thu, 01 Jan 1970 00:01:00 GMT', 1000)).toBe(60000);
    for (const value of [null, '', 'soon', '-2', '0', '9999999999']) {
      expect(retryAtFromHeader(value, 1000)).toBeUndefined();
    }
  });
  it('returns the real local rate-limit window without calling upstream again', async () => {
    let now = 1000;
    const fetcher = vi.fn(async () => new Response(JSON.stringify({status:'ok',records:[]})));
    const service = createOgdService({key:'test-only', budget:new LocalBudget(), fetcher, now:() => now});
    for (let i = 0; i < 5; i++) await service(id, 'client');
    expect(await service(id, 'client')).toEqual({ok:false,error:'rate_limited',retryAt:61000});
    expect(fetcher).toHaveBeenCalledTimes(1);
    now = 61000;
    expect((await service(id, 'client')).ok).toBe(false);
  });
  it('propagates a valid upstream retry time and omits missing times', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(null, {status:429, headers:{'retry-after':'12'}}))
      .mockResolvedValueOnce(new Response(null, {status:429}));
    const service = createOgdService({key:'test-only',budget:new LocalBudget(),fetcher,now:() => 1000});
    expect(await service(id,'a')).toEqual({ok:false,error:'rate_limited',retryAt:13000});
    expect(await service(id,'a')).toEqual({ok:false,error:'rate_limited'});
  });
});
