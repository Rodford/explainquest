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
 async context(id){const r=await db.query<any>('select * from attempts where id=$1',[id]);return {topic:r.rows[0].topic_title_snapshot,notes:r.rows[0].reference_notes_snapshot,priorExplanation:r.rows[0].prior_attempt_id ? (await db.query<any>('select explanation_text from attempts where id=$1',[r.rows[0].prior_attempt_id])).rows[0].explanation_text : null};},
 async cached(id){const r=await db.query<any>('select * from evaluations where attempt_id=$1',[id]);const e=r.rows[0];return e?{strengths:e.strengths,gaps:e.gaps,summary:e.feedback_text,followUpQuestion:e.follow_up_question,matchScore:e.match_score,needsMoreContext:e.needs_more_context}:null;},
 async complete(id,e,token,persistence){await db.query('select public.complete_attempt($1,$2::jsonb,$3,$4)',[id,JSON.stringify(persistence?{...e,persistence}:e),'test-provider',token]);},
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

// EXQ-100: verify recovery against committed SQL, with no provider requests.
async function recoverySnapshot(id: string) {
 const row = await db.query<any>('select id,explanation_text,reference_notes_snapshot,topic_title_snapshot,request_payload,status,evaluation_token from attempts where id=$1', [id]);
 return row.rows[0];
}
async function setRecoveryNotes(content: string) {
 await db.query('insert into reference_notes(user_id,topic_id,content) values($1,$2,$3) on conflict(topic_id) do update set content=excluded.content', [user,topic,content]);
}
it.each(['timeout','invalid-response','service-error'])('EXQ-100: %s saves failed state and preserves the original explanation and notes through retry', async kind => {
 await setRecoveryNotes('Notes at original submission');
 const p = input();
 const broken = vi.fn(async () => {
  if (kind === 'timeout') throw new DOMException('Provider timeout', 'TimeoutError');
  if (kind === 'service-error') throw new Error('Private provider diagnostic');
  return { ...result, matchScore: 999 };
 });
 await expect(submitExplanation(user,p,store,broken)).rejects.toMatchObject({status:503,message:'Your explanation is saved, but evaluation is unavailable.'});
 const lookup = await db.query<any>('select id from attempts where user_id=$1 and request_key=$2', [user,p.requestKey]);
 const id = lookup.rows[0].id;
 const failed = await recoverySnapshot(id);
 expect(failed).toMatchObject({status:'failed',explanation_text:p.explanation,reference_notes_snapshot:'Notes at original submission',request_payload:p});
 expect(await store.cached(id)).toBeNull();
 await setRecoveryNotes('Changed notes after failure');
 const retry = vi.fn(async (payload: typeof p, context: Awaited<ReturnType<SubmissionStore['context']>>) => {
  expect(payload).toEqual(p);
  expect(context.notes).toBe('Notes at original submission');
  return result;
 });
 const key = randomUUID();
 const recovered = await retryEvaluation(user,id,key,store,retry);
 expect(recovered).toMatchObject({attemptId:id,cached:false,evaluation:result});
 const completed = await recoverySnapshot(id);
 expect(completed).toMatchObject({status:'completed',explanation_text:failed.explanation_text,reference_notes_snapshot:failed.reference_notes_snapshot,request_payload:failed.request_payload});
 expect(completed.evaluation_token).not.toBe(failed.evaluation_token);
 const repeated = await retryEvaluation(user,id,key,store,retry);
 expect(repeated).toEqual({...recovered,cached:true});
 expect(retry).toHaveBeenCalledTimes(1);
 expect((await db.query<any>('select count(*)::int n from attempts where user_id=$1 and request_key=$2',[user,p.requestKey])).rows[0].n).toBe(1);
});
it.each(['minute','day'])('EXQ-100: %s retry quota denial leaves the entire saved row and retry key unchanged', async window => {
 await setRecoveryNotes('Protected snapshot');
 await db.exec(`update evaluation_limits set per_minute=${window === 'minute' ? 1 : 1000},per_day=${window === 'day' ? 1 : 10000}`);
 const p=input(), reserved=await store.reserve(user,p);
 await store.fail(reserved.attempt.id,reserved.attempt.token);
 const before=await recoverySnapshot(reserved.attempt.id);
 const usageBefore=(await db.query<any>('select count(*)::int n from evaluation_usage where user_id=$1',[user])).rows[0].n;
 const evaluator=vi.fn(async()=>result), key=randomUUID();
 await expect(retryEvaluation(user,reserved.attempt.id,key,store,evaluator)).rejects.toMatchObject({status:429});
 expect(await recoverySnapshot(reserved.attempt.id)).toEqual(before);
 expect(evaluator).not.toHaveBeenCalled();
 expect((await db.query<any>('select count(*)::int n from evaluation_retries where user_id=$1 and retry_key=$2',[user,key])).rows[0].n).toBe(0);
 expect((await db.query<any>('select count(*)::int n from evaluation_usage where user_id=$1',[user])).rows[0].n).toBe(usageBefore);
});
it('EXQ-100: denied foreign retry preserves owner state, usage and retry records', async()=>{
 const reserved=await store.reserve(user,input());await store.fail(reserved.attempt.id,reserved.attempt.token);
 const before=await recoverySnapshot(reserved.attempt.id),key=randomUUID(),evaluator=vi.fn(async()=>result);
 await expect(retryEvaluation(other,reserved.attempt.id,key,store,evaluator)).rejects.toMatchObject({status:404});
 expect(await recoverySnapshot(reserved.attempt.id)).toEqual(before);
 expect(evaluator).not.toHaveBeenCalled();
 expect((await db.query<any>('select count(*)::int n from evaluation_usage where user_id=$1',[other])).rows[0].n).toBe(0);
 expect((await db.query<any>('select count(*)::int n from evaluation_retries where retry_key=$1',[key])).rows[0].n).toBe(0);
});

// EXQ-101: linked revisions and immutable history against committed migrations.
async function historySnapshot(id: string) {
 return {
  attempt: (await db.query<any>('select * from attempts where id=$1',[id])).rows[0],
  evaluation: (await db.query<any>('select * from evaluations where attempt_id=$1',[id])).rows[0],
 };
}
it('EXQ-101: revision chains use current notes and prior explanation without changing either ancestor', async()=>{
 await setRecoveryNotes('Original notes');
 const p=input(), original=await submitExplanation(user,p,store,async()=>result);
 const before=await historySnapshot(original.attemptId);
 await setRecoveryNotes('Revised reference notes');
 const revised={...input(),explanation:'Revised explanation with a stopping condition.',priorAttemptId:original.attemptId};
 const evaluator=vi.fn(async (_payload: ReturnType<typeof input>, context: Awaited<ReturnType<SubmissionStore['context']>>) => {
  expect(context).toMatchObject({notes:'Revised reference notes',priorExplanation:p.explanation});
  return {...result,summary:'Revision feedback',matchScore:90};
 });
 const revision=await submitExplanation(user,revised,store,evaluator);
 const saved=await historySnapshot(revision.attemptId);
 expect(saved.attempt).toMatchObject({prior_attempt_id:original.attemptId,reference_notes_snapshot:'Revised reference notes',explanation_text:revised.explanation});
 expect(saved.evaluation.feedback_text).toBe('Revision feedback');
 const next=await submitExplanation(user,{...input(),priorAttemptId:revision.attemptId},store,async(_payload,context)=>{
  expect(context.priorExplanation).toBe(revised.explanation);return result;
 });
 expect(next.attemptId).not.toBe(revision.attemptId);
 expect(await historySnapshot(original.attemptId)).toEqual(before);
 expect(await historySnapshot(revision.attemptId)).toEqual(saved);
 expect((await submitExplanation(user,revised,store,evaluator)).cached).toBe(true);
 expect(evaluator).toHaveBeenCalledTimes(1);
});
it.each(['foreign-owner','different-topic','missing'])('EXQ-101: rejects %s original without a new attempt or quota charge', async kind=>{
 const sid=randomUUID(),tid=randomUUID(),owner=kind==='foreign-owner'?other:user;
 await db.query('insert into subjects(id,user_id,name) values($1,$2,$3)',[sid,owner,'Revision isolation']);
 await db.query('insert into topics(id,user_id,subject_id,title) values($1,$2,$3,$4)',[tid,owner,sid,'Other topic']);
 const original=await submitExplanation(owner,{...input(),topicId:tid},store,async()=>result);
 const before=await historySnapshot(original.attemptId);
 const usage=(await db.query<any>('select count(*)::int n from evaluation_usage')).rows[0].n;
 const p={...input(),priorAttemptId:kind==='missing'?randomUUID():original.attemptId},e=vi.fn(async()=>result);
 await expect(submitExplanation(user,p,store,e)).rejects.toMatchObject({status:404});
 expect(e).not.toHaveBeenCalled();
 expect((await db.query<any>('select count(*)::int n from attempts where request_key=$1',[p.requestKey])).rows[0].n).toBe(0);
 expect((await db.query<any>('select count(*)::int n from evaluation_usage')).rows[0].n).toBe(usage);
 expect(await historySnapshot(original.attemptId)).toEqual(before);
});
it('EXQ-101: failed revision and retry leave original content and feedback unchanged',async()=>{
 const original=await submitExplanation(user,input(),store,async()=>result),before=await historySnapshot(original.attemptId);
 const p={...input(),priorAttemptId:original.attemptId,explanation:'Revision that needs evaluation recovery.'};
 await expect(submitExplanation(user,p,store,async()=>{throw Error('timeout');})).rejects.toMatchObject({status:503});
 const failed=(await db.query<any>('select * from attempts where request_key=$1',[p.requestKey])).rows[0];
 expect(failed).toMatchObject({status:'failed',prior_attempt_id:original.attemptId,explanation_text:p.explanation});
 expect(await historySnapshot(original.attemptId)).toEqual(before);
 await retryEvaluation(user,failed.id,randomUUID(),store,async()=>({...result,summary:'Recovered revision'}));
 expect(await historySnapshot(original.attemptId)).toEqual(before);
 expect((await historySnapshot(failed.id)).attempt.status).toBe('completed');
});
it('EXQ-101: privileged writes cannot rewrite saved submission fields or evaluation feedback',async()=>{
 const original=await submitExplanation(user,input(),store,async()=>result),before=await historySnapshot(original.attemptId);
 const changes: Array<[string,unknown]> = [
  ['id',randomUUID()],['user_id',other],['topic_id',randomUUID()],
  ['explanation_text','Overwritten explanation'],['difficulty','intermediate'],
  ['prior_attempt_id',randomUUID()],['request_key',randomUUID()],['request_payload',{}],
  ['created_at','2000-01-01'],['topic_title_snapshot','Changed title'],['reference_notes_snapshot','Changed notes'],
 ];
 for(const [column,value] of changes){
  await expect(db.query(`update attempts set ${column}=$1 where id=$2`,[value,original.attemptId])).rejects.toMatchObject({code:'23514'});
  expect(await historySnapshot(original.attemptId)).toEqual(before);
 }
 for(const [column,value] of [['feedback_text','Rewritten'],['match_score',50],['follow_up_question','Changed?'],['rubric_version','rewritten-v2']] as const){
  await expect(db.query(`update evaluations set ${column}=$1 where attempt_id=$2`,[value,original.attemptId])).rejects.toMatchObject({code:'23514'});
  expect(await historySnapshot(original.attemptId)).toEqual(before);
 }
});
it('EXQ-101: original cannot be deleted alone while linked revision exists; topic cascade removes both',async()=>{
 const tid=randomUUID();
 await db.query('insert into topics(id,user_id,subject_id,title) values($1,$2,$3,$4)',[tid,user,subject,'Deletion fixture']);
 const original=await submitExplanation(user,{...input(),topicId:tid},store,async()=>result);
 const revision=await submitExplanation(user,{...input(),topicId:tid,priorAttemptId:original.attemptId},store,async()=>result);
 const before=await historySnapshot(original.attemptId);
 await expect(db.query('delete from attempts where id=$1',[original.attemptId])).rejects.toMatchObject({code:'23503'});
 expect(await historySnapshot(original.attemptId)).toEqual(before);
 await db.query('delete from topics where id=$1',[tid]);
 expect((await db.query<any>('select count(*)::int n from attempts where id in ($1,$2)',[original.attemptId,revision.attemptId])).rows[0].n).toBe(0);
 expect((await db.query<any>('select count(*)::int n from evaluations where attempt_id in ($1,$2)',[original.attemptId,revision.attemptId])).rows[0].n).toBe(0);
});

// EXQ-102/103: persisted score contract, metadata, and reusable rubrics.
it('EXQ-102: null context score completes, caches, and is not a low-score review topic',async()=>{
 const p=input(),unassessed={...result,matchScore:null,needsMoreContext:true};
 const evaluate=vi.fn(async()=>unassessed);
 const first=await submitExplanation(user,p,store,evaluate);
 const saved=await historySnapshot(first.attemptId);
 expect(saved.attempt.status).toBe('completed');
 expect(saved.evaluation).toMatchObject({match_score:null,needs_more_context:true});
 expect(await submitExplanation(user,p,store,evaluate)).toEqual({...first,cached:true});
 expect(evaluate).toHaveBeenCalledTimes(1);
 // Restrict this view query to the owner, just as the authenticated API does.
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
 expect((await db.query<any>('select * from review_queue where topic_id=$1',[topic])).rows).toEqual([]);
 await db.query("select set_config('request.jwt.claim.sub','',false)");
});
it.each([[true,0],[false,null],[false,-1],[false,101]])('EXQ-102: database rejects inconsistent/out-of-range context=%s score=%s atomically',async(needsMoreContext,matchScore)=>{
 const reserved=await store.reserve(user,input());
 await expect(store.complete(reserved.attempt.id,{...result,needsMoreContext,matchScore} as Evaluation,reserved.attempt.token)).rejects.toMatchObject({code:'23514'});
 expect(await store.cached(reserved.attempt.id)).toBeNull();
 expect((await historySnapshot(reserved.attempt.id)).attempt.status).toBe('processing');
});
it.each([0,100])('EXQ-102: legitimate numeric score %s remains supported',async matchScore=>{
 const saved=await submitExplanation(user,input(),store,async()=>({...result,matchScore}));
 expect((await store.cached(saved.attemptId))?.matchScore).toBe(matchScore);
});
it('EXQ-103: stores exact rubric criteria and versions without leaking internal metadata in submission response',async()=>{
 const persistence={rubricVersion:'fixture-rubric-v2',promptVersion:'fixture-prompt-v3',modelIdentifier:'fixture-model',criterionResults:[{concept:'Loops repeat',status:'correct' as const,feedback:'Explained repetition'}]};
 const p=input(),saved=await submitExplanation(user,p,store,async()=>({...result,persistence}));
 expect(saved.evaluation).toEqual(result);
 const before=await historySnapshot(saved.attemptId);
 expect(before.evaluation).toMatchObject({rubric_version:persistence.rubricVersion,prompt_version:persistence.promptVersion,model_identifier:persistence.modelIdentifier,criterion_results:persistence.criterionResults});
 expect(await submitExplanation(user,p,store,async()=>{throw Error('must not call');})).toEqual({...saved,cached:true});
 expect(await historySnapshot(saved.attemptId)).toEqual(before);
});
it('EXQ-103: malformed metadata cannot partially complete an attempt',async()=>{
 const reserved=await store.reserve(user,input());
 await expect(db.query('select complete_attempt($1,$2::jsonb,$3,$4)',[reserved.attempt.id,JSON.stringify({...result,persistence:{rubricVersion:'',criterionResults:{}}}),'fixture',reserved.attempt.token])).rejects.toMatchObject({code:'23514'});
 expect(await store.cached(reserved.attempt.id)).toBeNull();
 expect((await historySnapshot(reserved.attempt.id)).attempt.status).toBe('processing');
});
it('EXQ-103: canonical rubric survives repeated writers and is scoped to an owned topic',async()=>{
 const key='a'.repeat(64),rubric={needsMoreContext:false,contextIssue:null,clarificationQuestion:null,concepts:[{id:1,concept:'Loops repeat'}]};
 const save=async(payload:unknown)=>(await db.query<any>('select put_evaluation_rubric($1,$2,$3,$4::jsonb) rubric',[user,topic,key,JSON.stringify(payload)])).rows[0].rubric;
 expect(await save(rubric)).toEqual(rubric);
 expect(await save({...rubric,concepts:[{id:1,concept:'Different competing rubric'}]})).toEqual(rubric);
 expect((await db.query<any>('select rubric from evaluation_rubrics where user_id=$1 and topic_id=$2 and rubric_key=$3',[user,topic,key])).rows[0].rubric).toEqual(rubric);
 await expect(db.query('select put_evaluation_rubric($1,$2,$3,$4::jsonb)',[other,topic,key,JSON.stringify(rubric)])).rejects.toMatchObject({code:'23503'});
 const privileges=await db.query<any>("select has_table_privilege('authenticated','evaluation_rubrics','select') as client_read,has_function_privilege('authenticated','public.put_evaluation_rubric(uuid,uuid,text,jsonb)','execute') as client_write,has_table_privilege('service_role','evaluation_rubrics','update') as server_update,relrowsecurity from pg_class where oid='public.evaluation_rubrics'::regclass");
 expect(privileges.rows[0]).toEqual({client_read:false,client_write:false,server_update:false,relrowsecurity:true});
});
