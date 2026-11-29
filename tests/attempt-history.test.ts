import {beforeEach,it,expect,vi} from 'vitest';
const mock=vi.hoisted(()=>({authenticate:vi.fn(),submit:vi.fn(),store:vi.fn(),evaluate:vi.fn()}));
vi.mock('@/lib/supabase.server',()=>({authenticate:mock.authenticate}));
vi.mock('@/lib/submission',()=>({submitExplanation:mock.submit}));
vi.mock('@/lib/store.server',()=>({submissionStore:mock.store}));
vi.mock('@/lib/evaluator.server',()=>({evaluate:mock.evaluate}));
import {GET as history} from '../src/app/api/attempts/history/route';
import {GET as detail} from '../src/app/api/attempts/[id]/route';
import {GET as compare} from '../src/app/api/attempts/[id]/compare/route';
import {POST as revise} from '../src/app/api/attempts/[id]/revision/route';
import {compareText} from '../src/lib/attempt-history';
import {HttpError} from '../src/lib/http';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const id=(n:number)=>'aaaaaaaa-aaaa-4aaa-8aaa-'+String(n).padStart(12,'0');
let attempts:any[],evaluations:any[],failed:boolean;
function client(){
 return {from(table:string){
  let rows=[...(table==='attempts'?attempts:evaluations)],sorts:{key:string,ascending:boolean}[]=[];
  const builder:any={
   select:()=>builder,
   eq:(key:string,value:unknown)=>{rows=rows.filter(r=>r[key]===value);return builder;},
   order:(key:string,options:{ascending:boolean})=>{sorts.push({key,ascending:options.ascending});return builder;},
   maybeSingle:async()=>({data:rows[0]??null,error:failed?{message:'private failure'}:null}),
   range:async(start:number,end:number)=>{
    rows.sort((a,b)=>{for(const s of sorts){const c=String(a[s.key]).localeCompare(String(b[s.key]));if(c)return s.ascending?c:-c;}return 0;});
    return {data:rows.slice(start,end+1),error:failed?{message:'private failure'}:null};
   }
  };return builder;
 }};
}
const ctx=(n:number)=>({params:Promise.resolve({id:id(n)})});
const req=(path:string)=>new Request('http://localhost'+path);
const body=(data:unknown)=>new Request('http://localhost/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
beforeEach(()=>{
 vi.resetAllMocks();failed=false;
 attempts=[1,2,3].map(n=>({id:id(n),topic_id:id(20),user_id:n===3?other:owner,explanation_text:n===2?'A loop repeats. It stops when false.':'A loop repeats.',prior_attempt_id:n===2?id(1):null,status:'completed',created_at:'2026-11-28T12:00:00Z',difficulty:'beginner'}));
 evaluations=attempts.map((a,n)=>({attempt_id:a.id,user_id:a.user_id,match_score:n===0?75:100,needs_more_context:false,rubric_version:'v1',strengths:['Condition'],gaps:[]}));
 mock.authenticate.mockResolvedValue({client:client(),userId:owner});mock.store.mockReturnValue({});
 mock.submit.mockResolvedValue({attemptId:id(4),cached:false,evaluation:{}});
});
it('history scopes owner and uses stable ordering with bounded pagination',async()=>{
 const first=await history(req('/api/attempts/history?limit=1'));expect(first.status).toBe(200);
 expect(first.headers.get('Cache-Control')).toBe('private, no-store');
 const data=await first.json();expect(data.items.map((r:any)=>r.id)).toEqual([id(2)]);expect(data.nextOffset).toBe(1);
 const second=await(await history(req('/api/attempts/history?limit=1&offset=1'))).json();
 expect(second.items.map((r:any)=>r.id)).toEqual([id(1)]);expect(second.nextOffset).toBeNull();
});
it('topic filter returns an empty page for unavailable topics',async()=>{
 expect(await(await history(req('/api/attempts/history?topicId='+id(99)))).json()).toEqual({items:[],nextOffset:null});
});
it('rejects unbounded, duplicate and unknown filters before database access',async()=>{
 for(const q of ['limit=51','offset=-1','limit=1&limit=2','userId='+other,'topicId=bad']){
  expect((await history(req('/api/attempts/history?'+q))).status).toBe(400);
 }expect(mock.authenticate).not.toHaveBeenCalled();
});
it('all read paths require authentication',async()=>{
 mock.authenticate.mockRejectedValue(new HttpError(401,'Sign in.'));
 expect((await history(req('/api/attempts/history'))).status).toBe(401);
 expect((await detail(req('/api'),ctx(1))).status).toBe(401);
 expect((await compare(req('/api?with='+id(2)),ctx(1))).status).toBe(401);
});
it('detail exposes own saved feedback; foreign and absent attempts are indistinguishable',async()=>{
 const own=await detail(req('/api'),ctx(1));expect((await own.json()).evaluation.match_score).toBe(75);
 const foreign=await detail(req('/api'),ctx(3)),missing=await detail(req('/api'),ctx(99));
 expect(foreign.status).toBe(404);expect(missing.status).toBe(404);expect(await foreign.json()).toEqual(await missing.json());
});
it('pending or failed attempts remain readable without feedback',async()=>{
 attempts[0].status='failed';evaluations=[];
 const data=await(await detail(req('/api'),ctx(1))).json();expect(data.status).toBe('failed');expect(data.evaluation).toBeNull();
});
it('compares same-topic texts and compatible coverage scores',async()=>{
 const data=await(await compare(req('/api?with='+id(2)),ctx(1))).json();
 expect(data.diff.added).toBe(' It stops when false.');expect(data.diff.removed).toBe('');
 expect(data.scoreDelta).toBe(25);expect(data.scoresComparable).toBe(true);
});
it('does not imply score improvement across incompatible or uncertain evaluations',async()=>{
 evaluations[1].rubric_version='v2';
 expect((await(await compare(req('/api?with='+id(2)),ctx(1))).json()).scoreDelta).toBeNull();
 evaluations[1].rubric_version='v1';evaluations[1].needs_more_context=true;
 expect((await(await compare(req('/api?with='+id(2)),ctx(1))).json()).scoresComparable).toBe(false);
});
it('rejects cross-topic, same-record and foreign comparisons',async()=>{
 expect((await compare(req('/api?with='+id(1)),ctx(1))).status).toBe(400);
 expect((await compare(req('/api?with='+id(3)),ctx(1))).status).toBe(404);
 attempts[1].topic_id=id(21);
 expect((await compare(req('/api?with='+id(2)),ctx(1))).status).toBe(400);
});
it('revision derives original and topic from the authenticated record',async()=>{
 const response=await revise(body({requestKey:id(44),explanation:'  Revised text  ',difficulty:'beginner'}),ctx(1));
 expect(response.status).toBe(201);
 expect(mock.submit).toHaveBeenCalledWith(owner,{requestKey:id(44),explanation:'Revised text',difficulty:'beginner',topicId:id(20),priorAttemptId:id(1)},expect.anything(),mock.evaluate);
 expect(attempts[0].explanation_text).toBe('A loop repeats.');
});
it('revision rejects owner/topic injection and inaccessible originals',async()=>{
 expect((await revise(body({requestKey:id(44),explanation:'Revision',difficulty:'beginner',topicId:id(21)}),ctx(1))).status).toBe(400);
 expect((await revise(body({requestKey:id(44),explanation:'Revision',difficulty:'beginner'}),ctx(3))).status).toBe(404);
 expect(mock.submit).not.toHaveBeenCalled();
});
it('revision preserves idempotency response behavior',async()=>{
 const input={requestKey:id(44),explanation:'Revision',difficulty:'beginner'};
 mock.submit.mockResolvedValue({attemptId:id(4),cached:true,evaluation:{}});
 expect((await revise(body(input),ctx(1))).status).toBe(200);
 mock.submit.mockRejectedValue(new HttpError(409,'Already submitted.'));
 expect((await revise(body(input),ctx(1))).status).toBe(409);
});
it('database failures return generic errors',async()=>{
 failed=true;const response=await detail(req('/api'),ctx(1));expect(response.status).toBe(500);
 expect(await response.text()).not.toContain('private failure');
});
it('diff reconstructs exact input for deletions, replacement, unicode and unchanged text',()=>{
 for(const [a,b] of [['same','same'],['one two','one'],['cat','dog'],['😀a','😁a'],['x😀','y😀'],['','added'],['gone','']]){
  const d=compareText(a,b);expect(d.prefix+d.removed+d.suffix).toBe(a);expect(d.prefix+d.added+d.suffix).toBe(b);
 }
});
