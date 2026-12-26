import { describe, expect, it, vi } from 'vitest';
import { readableDate } from '../src/features/company-intelligence/CompanyProfile';
import { createOgdService, LocalBudget, normalizeRecord } from '../server/ogd';
const id='U62013MH2023PTC411571';
describe('refined profile and resilience',()=>{
  it('formats source dates without timezone drift',()=>{expect(readableDate('2023-10-05')).toBe('5 October 2023');expect(readableDate('2026-10-13T09:47:32Z')).toBe('13 October 2026');});
  it('rejects impossible and malformed dates',()=>{expect(readableDate('2023-02-30')).toBeUndefined();expect(readableDate('NA')).toBeUndefined();});
  it('handles missing fields and rejects mismatched records',()=>{const b={status:'ok',records:[{CIN:id,CompanyName:'Test',PaidupCapital:'NA'}]};const r=normalizeRecord(b,id,'CIN',0);expect(r.ok && r.profile.paidUpCapital).toBeUndefined();expect(normalizeRecord(b,'AAA-5960','LLPIN',0).ok).toBe(false);});
  it('blocks exhausted budgets without upstream requests',async()=>{const fetcher=vi.fn();const service=createOgdService({key:'test-only',budget:{clientAllowed:async()=>true,reserve:async()=>false},fetcher});expect(await service(id,'a')).toEqual({ok:false,error:'budget_exhausted'});expect(fetcher).not.toHaveBeenCalled();});
  it('reserves atomically under concurrent local calls',async()=>{const b=new LocalBudget();const results=await Promise.all(Array.from({length:150},()=>b.reserve(0)));expect(results.filter(Boolean)).toHaveLength(100);});
  it('rejects malformed JSON without caching it',async()=>{const fetcher=vi.fn(async()=>new Response('{'));const s=createOgdService({key:'test-only',budget:new LocalBudget(),fetcher});expect((await s(id,'a')).ok).toBe(false);await s(id,'a');expect(fetcher).toHaveBeenCalledTimes(2);});
  it('caches empty results briefly',async()=>{let now=0;const fetcher=vi.fn(async()=>new Response(JSON.stringify({status:'ok',records:[]})));const s=createOgdService({key:'test-only',budget:new LocalBudget(),fetcher,now:()=>now});await s(id,'a');await s(id,'a');expect(fetcher).toHaveBeenCalledTimes(1);now=600001;await s(id,'a');expect(fetcher).toHaveBeenCalledTimes(2);});
  it('redacts upstream exceptions',async()=>{const s=createOgdService({key:'test-only',budget:new LocalBudget(),fetcher:async()=>{throw Error('sensitive upstream details');}});expect(await s(id,'a')).toEqual({ok:false,error:'unavailable'});});
});
