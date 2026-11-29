import {beforeEach,it,expect,vi} from 'vitest';
const m=vi.hoisted(()=>({authenticate:vi.fn(),retry:vi.fn(),store:vi.fn(),evaluate:vi.fn()}));
vi.mock('@/lib/supabase.server',()=>({authenticate:m.authenticate}));
vi.mock('@/lib/store.server',()=>({submissionStore:m.store}));
vi.mock('@/lib/submission',()=>({retryEvaluation:m.retry}));
vi.mock('@/lib/evaluator.server',()=>({evaluate:m.evaluate}));
import {POST} from '../src/app/api/attempts/[id]/retry/route';
import {HttpError,RateLimitError} from '../src/lib/http';
const id='11111111-1111-4111-8111-111111111111',key='22222222-2222-4222-8222-222222222222';
const ctx={params:Promise.resolve({id})};
const request=(value:unknown)=>new Request('http://localhost/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
beforeEach(()=>{vi.resetAllMocks();m.authenticate.mockResolvedValue({userId:'verified-user'});m.store.mockReturnValue({});m.retry.mockResolvedValue({attemptId:id,cached:false,evaluation:{}});});
it('retry route derives user from authentication and passes only validated retry key',async()=>{
 const r=await POST(request({retryKey:key}),ctx);expect(r.status).toBe(200);
 expect(r.headers.get('Cache-Control')).toBe('private, no-store');
 expect(m.retry).toHaveBeenCalledWith('verified-user',id,key,expect.anything(),m.evaluate);
});
it('rejects injected ownership, text changes and missing retry keys',async()=>{
 for(const body of [{},{retryKey:key,userId:'foreign'},{retryKey:key,explanation:'changed'},{retryKey:'bad'}]){
  expect((await POST(request(body),ctx)).status).toBe(400);
 }expect(m.retry).not.toHaveBeenCalled();expect(m.authenticate).not.toHaveBeenCalled();
});
it('requires a valid session',async()=>{
 m.authenticate.mockRejectedValue(new HttpError(401,'Sign in.'));
 expect((await POST(request({retryKey:key}),ctx)).status).toBe(401);expect(m.retry).not.toHaveBeenCalled();
});
it('returns quota cooldown as 429 body and Retry-After header',async()=>{
 m.retry.mockRejectedValue(new RateLimitError('Daily evaluation limit reached.',3600));
 const r=await POST(request({retryKey:key}),ctx);expect(r.status).toBe(429);expect(r.headers.get('Retry-After')).toBe('3600');
 expect((await r.json()).retryAfterSeconds).toBe(3600);
});
