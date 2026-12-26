import { describe, expect, it, vi } from 'vitest';
import { capital, createOgdService, identifierKind, LocalBudget, normalizeRecord } from '../server/ogd';
import { formatRupees } from '../src/features/company-intelligence/format';
import { validateIdentifier } from '../src/core/validate';
const cin='U62013MH2023PTC411571', llp='AAA-5960';
const body=(id=cin)=>({status:'ok',updated_date:'2026-10-13T09:47:32Z',records:[{CIN:id,CompanyName:'EXAMPLE',CompanyStatus:'Active',AuthorizedCapital:'1000000',PaidupCapital:'NA',CompanyClass:'Private'}]});
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
describe('OGD normalization',()=>{
  it('accepts strict CIN and LLPIN',()=>{expect(identifierKind(cin)).toBe('CIN');expect(identifierKind(llp)).toBe('LLPIN');});
  it('rejects invalid and oversized input',()=>{expect(identifierKind('x'.repeat(500))).toBeNull();expect(identifierKind('AAA-12O4')).toBeNull();});
  it('matches CIN exactly',()=>expect(normalizeRecord(body(),cin,'CIN',0).ok).toBe(true));
  it('matches LLPIN in CIN field without company-only fields',()=>{const r=normalizeRecord(body(llp),llp,'LLPIN',0);expect(r.ok && r.profile.authorizedCapital).toBeUndefined();});
  it('rejects mismatched and ambiguous records',()=>{expect(normalizeRecord(body(llp),cin,'CIN',0)).toEqual({ok:false,error:'unexpected'});expect(normalizeRecord({...body(),records:[...body().records,...body().records]},cin,'CIN',0)).toEqual({ok:false,error:'unexpected'});});
  it('distinguishes empty and malformed responses',()=>{expect(normalizeRecord({status:'ok',records:[]},cin,'CIN',0)).toEqual({ok:false,error:'not_found'});expect(normalizeRecord({},cin,'CIN',0)).toEqual({ok:false,error:'unexpected'});});
  it('does not turn missing capital into zero',()=>{expect(capital('NA')).toBeUndefined();expect(capital(null)).toBeUndefined();expect(formatRupees(undefined)).toBeUndefined();expect(formatRupees('1234567')).toBe('₹12,34,567');});
});
describe('OGD service',()=>{
  it('caches and coalesces concurrent calls',async()=>{const fetcher=vi.fn(async()=>reply(body()));const service=createOgdService({key:'test-only',budget:new LocalBudget(),fetcher});await Promise.all([service(cin,'a'),service(cin,'b')]);await service(cin,'c');expect(fetcher).toHaveBeenCalledTimes(1);});
  it.each([[401,'configuration'],[403,'configuration'],[429,'rate_limited'],[500,'unavailable']])('handles HTTP %s',async(status,error)=>{const service=createOgdService({key:'test-only',budget:new LocalBudget(),fetcher:async()=>reply({},status as number)});expect(await service(cin,'a')).toEqual({ok:false,error});});
  it('handles timeouts without leaking errors',async()=>{const service=createOgdService({key:'test-only',budget:new LocalBudget(),fetcher:async()=>{throw new DOMException('private','TimeoutError');}});expect(await service(cin,'a')).toEqual({ok:false,error:'timeout'});});
  it('enforces client and global budgets',async()=>{const budget=new LocalBudget();for(let i=0;i<5;i++)expect(await budget.clientAllowed('a',0)).toBe(true);expect(await budget.clientAllowed('a',0)).toBe(false);const reservations=await Promise.all(Array.from({length:101},()=>budget.reserve(0)));expect(reservations.filter(Boolean)).toHaveLength(100);});
  it('fails closed without a budget and preserves local validation',async()=>{const fetcher=vi.fn();expect(await createOgdService({key:'test-only',fetcher})(cin,'a')).toEqual({ok:false,error:'configuration'});expect(fetcher).not.toHaveBeenCalled();expect(validateIdentifier(cin).status).toBe('valid');});
  it('does not cache failures',async()=>{const fetcher=vi.fn(async()=>reply({},500));const service=createOgdService({key:'test-only',budget:new LocalBudget(),fetcher});await service(cin,'a');await service(cin,'a');expect(fetcher).toHaveBeenCalledTimes(2);});
  it('rejects invalid input before fetching',async()=>{const fetcher=vi.fn();const service=createOgdService({key:'test-only',budget:new LocalBudget(),fetcher});expect(await service('bad','a')).toEqual({ok:false,error:'invalid'});expect(fetcher).not.toHaveBeenCalled();});
});
