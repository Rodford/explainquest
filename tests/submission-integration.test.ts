import {beforeAll,beforeEach,afterAll,it,expect,vi} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
it('expired minute and previous UTC-day usage no longer blocks new work',async()=>{
 await db.exec('update evaluation_limits set per_minute=1,per_day=2');
 await store.charge(user);
 await db.query("update evaluation_usage set started_at=clock_timestamp()-interval '61 seconds' where user_id=$1",[user]);
 await store.charge(user);
 await expect(store.charge(user)).rejects.toMatchObject({status:429});
 await db.query("update evaluation_usage set started_at=(date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC')-interval '1 second' where user_id=$1",[user]);
 await store.charge(user);
});
it('one student exhausting limits does not block another, and cached work is free',async()=>{
 await db.exec('update evaluation_limits set per_minute=1,per_day=1');
 const p=input(),e=vi.fn(async()=>result);await submitExplanation(user,p,store,e);
 expect((await submitExplanation(user,p,store,e)).cached).toBe(true);
 await store.charge(other);
 expect((await db.query<any>('select count(*)::int n from evaluation_usage')).rows[0].n).toBe(2);
});
it('browser roles cannot alter quotas, meter usage, or start retries directly',async()=>{
 const r=await db.query<any>("select has_table_privilege('authenticated','evaluation_limits','update') a,has_table_privilege('authenticated','evaluation_usage','insert') b,has_function_privilege('anon','public.reserve_evaluation_retry(uuid,uuid,uuid)','execute') c,has_function_privilege('authenticated','public.consume_evaluation_quota(uuid)','execute') d");
 expect(r.rows[0]).toEqual({a:false,b:false,c:false,d:false});
});
it('quota rejection during provider backoff leaves the saved attempt failed and returns 429',async()=>{
 await db.exec('update evaluation_limits set per_minute=1,per_day=1');
 const p=input();
 await expect(submitExplanation(user,p,store,async(_input,_context,hooks)=>{await hooks.beforeRetry();return result;})).rejects.toMatchObject({status:429});
 const row=await db.query<any>('select status from attempts where user_id=$1 and request_key=$2',[user,p.requestKey]);expect(row.rows[0].status).toBe('failed');
});
it('explicit retry uses one saved attempt and one active worker across concurrent clicks',async()=>{
 const p=input(),first=await store.reserve(user,p);await store.fail(first.attempt.id,first.attempt.token);
 const retryKey=randomUUID();let release!:()=>void;let start!:()=>void;
 const ready=new Promise<void>(r=>start=r),gate=new Promise<void>(r=>release=r);
 const e=vi.fn(async()=>{start();await gate;return result;});
 const winner=retryEvaluation(user,first.attempt.id,retryKey,store,e);await ready;
 const dup=await Promise.allSettled(Array.from({length:19},()=>retryEvaluation(user,first.attempt.id,retryKey,store,e)));
 expect(dup.every(r=>r.status==='rejected'&&r.reason.status===409)).toBe(true);
 await expect(retryEvaluation(user,first.attempt.id,randomUUID(),store,e)).rejects.toMatchObject({status:409});
 release();const finished=await winner;expect(finished.attemptId).toBe(first.attempt.id);expect(e).toHaveBeenCalledTimes(1);
 const replay=await retryEvaluation(user,first.attempt.id,retryKey,store,e);expect(replay.cached).toBe(true);
 const counts=await db.query<any>('select (select count(*)::int from attempts where user_id=$1 and request_key=$2) attempts,(select count(*)::int from evaluations where attempt_id=$3) evaluations,(select count(*)::int from evaluation_usage where user_id=$1) usage',[user,p.requestKey,first.attempt.id]);
 expect(counts.rows[0]).toEqual({attempts:1,evaluations:1,usage:2});
});
it('retry keys cannot reopen a failed retry or switch attempts',async()=>{
 const a=await store.reserve(user,input()),b=await store.reserve(user,input());
 await store.fail(a.attempt.id,a.attempt.token);await store.fail(b.attempt.id,b.attempt.token);
 const key=randomUUID(),e=vi.fn(async()=>{throw Error('unavailable');});
 await expect(retryEvaluation(user,a.attempt.id,key,store,e)).rejects.toMatchObject({status:503});
 await expect(retryEvaluation(user,a.attempt.id,key,store,e)).rejects.toMatchObject({status:409});
 await expect(retryEvaluation(user,b.attempt.id,key,store,e)).rejects.toMatchObject({status:409});expect(e).toHaveBeenCalledTimes(1);
});
it('foreign retries are denied before provider calls',async()=>{
 const a=await store.reserve(user,input());await store.fail(a.attempt.id,a.attempt.token);const e=vi.fn(async()=>result);
 await expect(retryEvaluation(other,a.attempt.id,randomUUID(),store,e)).rejects.toMatchObject({status:404});expect(e).not.toHaveBeenCalled();
});
it('stale workers cannot fail or complete the newer retry',async()=>{
 const old=await store.reserve(user,input());await store.fail(old.attempt.id,old.attempt.token);
 const current=await store.retry(user,old.attempt.id,randomUUID());
 expect(current.attempt.token).not.toBe(old.attempt.token);
 await store.fail(old.attempt.id,old.attempt.token);
 expect((await db.query<any>('select status from attempts where id=$1',[old.attempt.id])).rows[0].status).toBe('processing');
 await expect(store.complete(old.attempt.id,result,old.attempt.token)).rejects.toThrow('Stale evaluation worker');
 expect(await store.cached(old.attempt.id)).toBeNull();
 await store.complete(current.attempt.id,result,current.attempt.token);expect(await store.cached(old.attempt.id)).toEqual(result);
});
it('atomic minute quota admits exactly five of ten parallel new submissions',async()=>{
 await db.exec('update evaluation_limits set per_minute=5,per_day=50');
 const e=vi.fn(async()=>result);
 const responses=await Promise.allSettled(Array.from({length:10},()=>submitExplanation(user,input(),store,e)));
 expect(responses.filter(r=>r.status==='fulfilled')).toHaveLength(5);
 const denied=responses.filter(r=>r.status==='rejected');expect(denied).toHaveLength(5);
 expect(denied.every(r=>r.status==='rejected'&&r.reason.status===429)).toBe(true);
 expect(e).toHaveBeenCalledTimes(5);
 const limitError=(denied[0] as PromiseRejectedResult).reason;
 const response=errorResponse(limitError);expect(response.status).toBe(429);
 expect(Number(response.headers.get('Retry-After'))).toBeGreaterThan(0);
 expect((await db.query<any>('select count(*)::int n from evaluation_usage where user_id=$1',[user])).rows[0].n).toBe(5);
});
it('daily cap blocks retries without changing saved failed state or consuming retry key',async()=>{
 await db.exec('update evaluation_limits set per_minute=1000,per_day=1');
 const a=await store.reserve(user,input());await store.fail(a.attempt.id,a.attempt.token);
 const e=vi.fn(async()=>result);
 await expect(retryEvaluation(user,a.attempt.id,randomUUID(),store,e)).rejects.toMatchObject({status:429});
 expect(e).not.toHaveBeenCalled();
 const saved=await db.query<any>('select status from attempts where id=$1',[a.attempt.id]);expect(saved.rows[0].status).toBe('failed');
 expect((await db.query<any>('select count(*)::int n from evaluation_retries where attempt_id=$1',[a.attempt.id])).rows[0].n).toBe(0);
});
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {submitExplanation,retryEvaluation,type SubmissionStore} from '../src/lib/submission';
import {explanationSchema,type Evaluation} from '../src/lib/validation';
import {HttpError,RateLimitError,errorResponse} from '../src/lib/http';
vi.mock('@/lib/supabase.server',()=>({authenticate:vi.fn(async()=>({userId:user}))}));
vi.mock('@/lib/store.server',()=>({submissionStore:()=>store}));
vi.mock('@/lib/evaluator.server',()=>({evaluate:(...args:unknown[])=>routeEvaluator(...args)}));
import {POST} from '../src/app/api/attempts/route';
const routeEvaluator=vi.fn(async(..._args:unknown[])=>result);
const db=new PGlite();
const user=randomUUID(),other=randomUUID(),topic=randomUUID(),subject=randomUUID();
const result:Evaluation={strengths:['Condition'],gaps:[],summary:'Complete.',followUpQuestion:'What happens next?',matchScore:100,needsMoreContext:false};
const input=()=>explanationSchema.parse({topicId:topic,requestKey:randomUUID(),explanation:'A loop repeats while its condition is true.',difficulty:'beginner'});
function dbError(e:any):never{
 if(e.code==='PT429')throw new RateLimitError(e.message,Number(e.detail));
 if(['23505','PT409'].includes(e.code))throw new HttpError(409,'Conflict');
 if(e.code==='23503')throw new HttpError(404,'Not found');throw e;
}
const store:SubmissionStore={
 async reserve(userId,payload){try{const r=await db.query<{r:any}>('select public.reserve_attempt($1,$2::jsonb) r',[userId,JSON.stringify(payload)]);return r.rows[0].r;}catch(e:any){dbError(e);}},
 async context(id){const r=await db.query<any>('select * from attempts where id=$1',[id]);return {topic:r.rows[0].topic_title_snapshot,notes:r.rows[0].reference_notes_snapshot,priorExplanation:null};},
 async cached(id){const r=await db.query<any>('select * from evaluations where attempt_id=$1',[id]);const e=r.rows[0];return e?{strengths:e.strengths,gaps:e.gaps,summary:e.feedback_text,followUpQuestion:e.follow_up_question,matchScore:e.match_score,needsMoreContext:e.needs_more_context}:null;},
 async complete(id,e,token){await db.query('select public.complete_attempt($1,$2::jsonb,$3,$4)',[id,JSON.stringify(e),'test-provider',token]);},
 async fail(id,token){await db.query('select public.fail_evaluation($1,$2)',[id,token]);},
 async charge(userId){try{await db.query('select public.consume_evaluation_quota($1)',[userId]);}catch(e){dbError(e);}},
 async retry(userId,id,key){try{const r=await db.query<any>('select public.reserve_evaluation_retry($1,$2,$3) r',[userId,id,key]);return r.rows[0].r;}catch(e){dbError(e);}},
};
beforeAll(async()=>{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,public to anon,authenticated,service_role;");
 for(const f of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile('supabase/migrations/'+f,'utf8'));
 await db.query('insert into auth.users(id) values($1),($2)',[user,other]);
 await db.query('insert into subjects(id,user_id,name) values($1,$2,$3)',[subject,user,'CS']);
 await db.query('insert into topics(id,user_id,subject_id,title) values($1,$2,$3,$4)',[topic,user,subject,'Loops']);
},30000);
beforeEach(async()=>{await db.exec('delete from public.evaluation_usage;update public.evaluation_limits set per_minute=1000,per_day=10000;');});
afterAll(async()=>{await db.close();});
it('20 simultaneous submissions persist one attempt and invoke evaluator once',async()=>{
 const payload=input();let release!:()=>void;let started!:()=>void;
 const ready=new Promise<void>(r=>started=r),gate=new Promise<void>(r=>release=r);
 const evaluate=vi.fn(async()=>{started();await gate;return result;});
 const first=submitExplanation(user,payload,store,evaluate);await ready;
 const duplicates=await Promise.allSettled(Array.from({length:19},()=>submitExplanation(user,payload,store,evaluate)));
 expect(duplicates.every(r=>r.status==='rejected'&&r.reason.status===409)).toBe(true);
 release();const winner=await first;expect(winner.cached).toBe(false);expect(evaluate).toHaveBeenCalledTimes(1);
 const count=await db.query<any>('select count(*)::int n from attempts where user_id=$1 and request_key=$2',[user,payload.requestKey]);expect(count.rows[0].n).toBe(1);
 const replay=await submitExplanation(user,payload,store,evaluate);expect(replay).toEqual({...winner,cached:true});expect(evaluate).toHaveBeenCalledTimes(1);
});
it('changed payload conflicts even after completion',async()=>{
 const p=input(),e=vi.fn(async()=>result);await submitExplanation(user,p,store,e);
 await expect(submitExplanation(user,{...p,explanation:'Different'},store,e)).rejects.toMatchObject({status:409});expect(e).toHaveBeenCalledTimes(1);
});
it('provider failure stays saved and duplicate does not invoke again',async()=>{
 const p=input(),e=vi.fn(async()=>{throw Error('timeout');});
 await expect(submitExplanation(user,p,store,e)).rejects.toMatchObject({status:503});
 await expect(submitExplanation(user,p,store,e)).rejects.toMatchObject({status:409});expect(e).toHaveBeenCalledTimes(1);
});
it('in-progress reservation survives lost worker without re-dispatch',async()=>{
 const p=input(),e=vi.fn(async()=>result);await store.reserve(user,p);
 await expect(submitExplanation(user,p,store,e)).rejects.toMatchObject({status:409});expect(e).not.toHaveBeenCalled();
});
it('foreign topic and foreign prior attempt never call provider',async()=>{
 const e=vi.fn(async()=>result);
 await expect(submitExplanation(other,input(),store,e)).rejects.toMatchObject({status:404});
 await expect(submitExplanation(user,{...input(),priorAttemptId:randomUUID()},store,e)).rejects.toMatchObject({status:404});expect(e).not.toHaveBeenCalled();
});
it('same key can belong to separate users',async()=>{
 const sid=randomUUID(),tid=randomUUID(),p=input();
 await db.query('insert into subjects(id,user_id,name) values($1,$2,$3)',[sid,other,'CS']);
 await db.query('insert into topics(id,user_id,subject_id,title) values($1,$2,$3,$4)',[tid,other,sid,'Loops']);
 const e=vi.fn(async()=>result);await submitExplanation(user,p,store,e);
 await submitExplanation(other,{...p,topicId:tid},store,e);expect(e).toHaveBeenCalledTimes(2);
});
it('completion is atomic and repeat completion does not replace result',async()=>{
 const p=input(),r=await store.reserve(user,p);
 await expect(store.complete(r.attempt.id,{...result,matchScore:101},r.attempt.token)).rejects.toThrow();
 expect(await store.cached(r.attempt.id)).toBeNull();
 await store.complete(r.attempt.id,result,r.attempt.token);await store.complete(r.attempt.id,{...result,matchScore:50},r.attempt.token);
 expect(await store.cached(r.attempt.id)).toEqual(result);
});
it('browser roles cannot call server reservation or completion',async()=>{
 const r=await db.query<any>("select has_function_privilege('authenticated','public.reserve_attempt(uuid,jsonb)','execute') a,has_function_privilege('anon','public.complete_attempt(uuid,jsonb,text,uuid)','execute') b");
 expect(r.rows[0]).toEqual({a:false,b:false});
});
it('revision persists a separate linked record and preserves original text and feedback',async()=>{
 const originalInput=input(),e=vi.fn(async()=>result);
 const original=await submitExplanation(user,originalInput,store,e);
 const revisionInput={...input(),explanation:'A loop stops once the condition becomes false.',priorAttemptId:original.attemptId};
 const revision=await submitExplanation(user,revisionInput,store,e);
 expect(revision.attemptId).not.toBe(original.attemptId);
 const rows=await db.query<any>('select id,explanation_text,prior_attempt_id from attempts where id in ($1,$2)',[original.attemptId,revision.attemptId]);
 expect(rows.rows.find(a=>a.id===original.attemptId).explanation_text).toBe(originalInput.explanation);
 expect(rows.rows.find(a=>a.id===revision.attemptId).prior_attempt_id).toBe(original.attemptId);
 expect(await store.cached(original.attemptId)).toEqual(result);
 const duplicate=await submitExplanation(user,revisionInput,store,e);
 expect(duplicate.cached).toBe(true);expect(duplicate.attemptId).toBe(revision.attemptId);expect(e).toHaveBeenCalledTimes(2);
});
it('actual HTTP handler returns 201 then cached 200, and 409 on changed input',async()=>{
 const p=input();
 const req=(body:unknown)=>new Request('http://localhost/api/attempts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const first=await POST(req(p));expect(first.status).toBe(201);
 const replay=await POST(req(p));expect(replay.status).toBe(200);expect((await replay.json()).cached).toBe(true);
 expect(replay.headers.get('Cache-Control')).toBe('private, no-store');
 expect((await POST(req({...p,explanation:'Changed text'}))).status).toBe(409);
 expect(routeEvaluator).toHaveBeenCalledTimes(1);
});

it('unauthenticated submissions are rejected before evaluation', async () => {
  const { authenticate } = await import(
    '@/lib/supabase.server'
  );

  vi.mocked(authenticate).mockRejectedValueOnce(
    new HttpError(401, 'Authentication required')
  );

  const payload = input();

  const request = new Request(
    'http://localhost/api/attempts',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    }
  );

  const response = await POST(request);

  expect(response.status).toBe(401);
  expect(routeEvaluator).not.toHaveBeenCalled();

  const records = await db.query<{ n: number }>(
    'select count(*)::int n from attempts where request_key=$1',
    [payload.requestKey]
  );

  expect(records.rows[0].n).toBe(0);
});
