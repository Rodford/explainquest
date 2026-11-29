import {beforeEach,describe,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({authenticate:vi.fn(),createClient:vi.fn(),submit:vi.fn(),store:vi.fn(),evaluate:vi.fn(),from:vi.fn(),insert:vi.fn(),upsert:vi.fn(),select:vi.fn(),single:vi.fn(),signUp:vi.fn(),signIn:vi.fn(),recover:vi.fn()}));
vi.mock('@/lib/env.server',()=>({env:{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:'fixture'}}));
vi.mock('@supabase/supabase-js',()=>({createClient:mocks.createClient}));
vi.mock('@/lib/supabase.server',()=>({authenticate:mocks.authenticate}));
vi.mock('@/lib/submission',()=>({submitExplanation:mocks.submit}));
vi.mock('@/lib/store.server',()=>({submissionStore:mocks.store}));
vi.mock('@/lib/evaluator.server',()=>({evaluate:mocks.evaluate}));
import {POST as auth} from '../src/app/api/auth/[action]/route';
import {POST as material} from '../src/app/api/materials/[resource]/route';
import {POST as attempt} from '../src/app/api/attempts/route';
const id='11111111-1111-4111-8111-111111111111';
const req=(input:unknown)=>new Request('http://localhost/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
const routes=[
  {name:'sign-up',valid:{email:'a@example.com',password:'long-password-123'},run:(r:Request)=>auth(r,{params:Promise.resolve({action:'sign-up'})})},
  {name:'sign-in',valid:{email:'a@example.com',password:'existing'},run:(r:Request)=>auth(r,{params:Promise.resolve({action:'sign-in'})})},
  {name:'recover',valid:{email:'a@example.com'},run:(r:Request)=>auth(r,{params:Promise.resolve({action:'recover'})})},
  {name:'subjects',valid:{name:'CS'},run:(r:Request)=>material(r,{params:Promise.resolve({resource:'subjects'})})},
  {name:'topics',valid:{subjectId:id,title:'Loops'},run:(r:Request)=>material(r,{params:Promise.resolve({resource:'topics'})})},
  {name:'reference-notes',valid:{topicId:id,content:'Notes'},run:(r:Request)=>material(r,{params:Promise.resolve({resource:'reference-notes'})})},
  {name:'attempts',valid:{topicId:id,requestKey:id,explanation:'A loop repeats.',difficulty:'beginner'},run:attempt},
];
beforeEach(()=>{
  vi.clearAllMocks();
  mocks.single.mockResolvedValue({data:{id},error:null});
  mocks.select.mockReturnValue({single:mocks.single});
  mocks.insert.mockReturnValue({select:mocks.select});mocks.upsert.mockReturnValue({select:mocks.select});
  mocks.from.mockReturnValue({insert:mocks.insert,upsert:mocks.upsert});
  mocks.authenticate.mockResolvedValue({userId:id,client:{from:mocks.from}});
  mocks.signUp.mockResolvedValue({data:{user:{id}},error:null});mocks.signIn.mockResolvedValue({data:{user:{id}},error:null});mocks.recover.mockResolvedValue({error:null});
  mocks.createClient.mockReturnValue({auth:{signUp:mocks.signUp,signInWithPassword:mocks.signIn,resetPasswordForEmail:mocks.recover}});
  mocks.store.mockReturnValue({});mocks.submit.mockResolvedValue({attemptId:id,cached:false,evaluation:{}});
});
describe('Actual route validation before external effects',()=>{
  for(const route of routes){
    it(`${route.name}: invalid bodies return HTTP 400 and never reach providers`,async()=>{
      for(const input of [{},null,[],{...route.valid,user_id:id},{...route.valid,score:100}]) {
        const response=await route.run(req(input));expect(response.status).toBe(400);
      }
      expect(mocks.authenticate).not.toHaveBeenCalled();expect(mocks.createClient).not.toHaveBeenCalled();
      expect(mocks.from).not.toHaveBeenCalled();expect(mocks.submit).not.toHaveBeenCalled();expect(mocks.evaluate).not.toHaveBeenCalled();
    });
    it(`${route.name}: valid input proceeds through handler with mocked services`,async()=>{
      const response=await route.run(req(route.valid));expect([200,201]).toContain(response.status);
    });
    it(`${route.name}: malformed JSON returns HTTP 400`,async()=>{
      const response=await route.run(new Request('http://localhost/api',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"broken"'}));
      expect(response.status).toBe(400);expect(mocks.authenticate).not.toHaveBeenCalled();expect(mocks.createClient).not.toHaveBeenCalled();expect(mocks.submit).not.toHaveBeenCalled();
    });
  }
  it('normalizes explanation before dispatch and derives owner from session',async()=>{
    await attempt(req({...routes[6].valid,explanation:'  A loop repeats.  '}));
    expect(mocks.submit).toHaveBeenCalledWith(id,expect.objectContaining({explanation:'A loop repeats.',priorAttemptId:null}),expect.anything(),mocks.evaluate);
  });
  it('returns 404 for unsupported actions/resources',async()=>{
    expect((await auth(req({}),{params:Promise.resolve({action:'unknown'})})).status).toBe(404);
    expect((await material(req({}),{params:Promise.resolve({resource:'unknown'})})).status).toBe(404);
    expect(mocks.createClient).not.toHaveBeenCalled();expect(mocks.authenticate).not.toHaveBeenCalled();
  });
});
