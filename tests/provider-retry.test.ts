import {it,expect,vi} from 'vitest';
import {providerRequest} from '../src/lib/provider-retry';
import {RateLimitError} from '../src/lib/http';
const response=(status:number,code?:string,headers?:Record<string,string>)=>Response.json({error:{code}},{status,headers});
function setup(responses:Response[]){
 const fetch=vi.fn();for(const r of responses)fetch.mockResolvedValueOnce(r);
 const sleep=vi.fn(async()=>{}),charge=vi.fn(async()=>{});
 return {deps:{fetch,sleep,random:()=>0,now:()=>0},hooks:{beforeRetry:charge},fetch,sleep,charge};
}
it('backs off exponentially and meters each extra provider dispatch',async()=>{
 const x=setup([response(503),response(503),response(200)]);
 expect((await providerRequest('https://example.test',{},x.hooks,x.deps)).status).toBe(200);
 expect(x.fetch).toHaveBeenCalledTimes(3);expect(x.charge).toHaveBeenCalledTimes(2);
 expect(x.sleep.mock.calls.map(c=>(c as unknown[])[0])).toEqual([500,1000]);
});
it('caps automatic retries at three total requests',async()=>{
 const x=setup([response(503),response(503),response(503)]);
 expect((await providerRequest('https://example.test',{},x.hooks,x.deps)).status).toBe(503);
 expect(x.fetch).toHaveBeenCalledTimes(3);
});
it('respects provider Retry-After and stops when the requested wait exceeds the bound',async()=>{
 const x=setup([response(429,'rate_limit_exceeded',{'Retry-After':'2'}),response(200)]);
 await providerRequest('https://example.test',{},x.hooks,x.deps);
 expect(x.sleep).toHaveBeenCalledWith(2000,undefined);
 const y=setup([response(503,undefined,{'Retry-After':'60'})]);
 expect((await providerRequest('https://example.test',{},y.hooks,y.deps)).status).toBe(503);
 expect(y.charge).not.toHaveBeenCalled();expect(y.fetch).toHaveBeenCalledTimes(1);
});
it('does not retry exhausted billing quota, invalid credentials, refusal or validation errors',async()=>{
 for(const r of [response(429,'insufficient_quota'),response(429),response(401),response(403),response(400),response(200)]){
  const x=setup([r]);await providerRequest('https://example.test',{},x.hooks,x.deps);
  expect(x.fetch).toHaveBeenCalledTimes(1);expect(x.charge).not.toHaveBeenCalled();
 }
});
it('does not automatically replay ambiguous network failures',async()=>{
 const x=setup([]);x.fetch.mockRejectedValue(new Error('network timeout'));
 await expect(providerRequest('https://example.test',{},x.hooks,x.deps)).rejects.toThrow('network timeout');
 expect(x.fetch).toHaveBeenCalledTimes(1);expect(x.charge).not.toHaveBeenCalled();
});
it('local usage denial blocks the next provider request',async()=>{
 const x=setup([response(503)]);x.charge.mockRejectedValue(new RateLimitError('Wait',60));
 await expect(providerRequest('https://example.test',{},x.hooks,x.deps)).rejects.toMatchObject({status:429});
 expect(x.fetch).toHaveBeenCalledTimes(1);
});
it('shared timeout aborts backoff before charging or redispatching',async()=>{
 const c=new AbortController(),x=setup([response(503)]);
 x.sleep.mockImplementation(async()=>{c.abort();});
 await expect(providerRequest('https://example.test',{signal:c.signal},x.hooks,x.deps)).rejects.toThrow();
 expect(x.charge).not.toHaveBeenCalled();expect(x.fetch).toHaveBeenCalledTimes(1);
});
