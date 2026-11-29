import {beforeAll,afterAll,it,expect} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const db=new PGlite();
beforeAll(async()=>{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,public to anon,authenticated,service_role;");
 for(const f of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile('supabase/migrations/'+f,'utf8'));
 for(const f of ['exq94_01_quest_contract.sql','exq94_02_topic_deletion.sql'])await db.exec(await readFile('supabase/drafts/'+f,'utf8'));
},30000);
afterAll(()=>db.close());
async function fixture(){
 const user=randomUUID(),subject=randomUUID(),topic=randomUUID(),original=randomUUID(),revision=randomUUID(),open=randomUUID(),done=randomUUID();
 await db.query('insert into auth.users values($1)',[user]);
 await db.query("insert into subjects(id,user_id,name) values($1,$2,'CS')",[subject,user]);
 await db.query("insert into topics(id,user_id,subject_id,title) values($1,$2,$3,'Loops')",[topic,user,subject]);
 await db.query("insert into reference_notes(user_id,topic_id,content) values($1,$2,'Notes')",[user,topic]);
 for(const [id,prior] of [[original,null],[revision,original]]){
  await db.query("insert into attempts(id,user_id,topic_id,explanation_text,difficulty,prior_attempt_id,topic_title_snapshot,status,request_key,request_payload) values($1,$2,$3,'Explanation','beginner',$4,'Loops','completed',$5,'{}')",[id,user,topic,prior,randomUUID()]);
  await db.query("insert into evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version) values($1,$2,'[]','[]','Good','Why?',100,false,'v1','[]','test','v1')",[user,id]);
 }
 await db.query("insert into quests(id,user_id,topic_id,quest_date,status,qualifying_attempt_id,completed_at) values($1,$3,$4,current_date,'open',null,null),($2,$3,$4,current_date,'completed',$5,'2026-11-28T12:00:00Z')",[open,done,user,topic,revision]);
 await db.query('insert into xp_events(user_id,quest_id,xp_amount) values($1,$2,50)',[user,done]);
 await db.query("insert into user_progress values($1,50,3,'2026-11-28')",[user]);
 await db.query('select consume_evaluation_quota($1)',[user]);
 return {user,subject,topic,original,revision,open,done};
}
const preview=async(f:Awaited<ReturnType<typeof fixture>>)=>(await db.query<any>('select topic_deletion_preview($1,$2) r',[f.user,f.topic])).rows[0].r;
const remove=async(f:Awaited<ReturnType<typeof fixture>>,title='Loops')=>db.query('select delete_topic_confirmed($1,$2,$3)',[f.user,f.topic,title]);
async function count(table:string,user:string){return (await db.query<any>('select count(*)::int n from '+table+' where user_id=$1',[user])).rows[0].n;}
it('preview and cancelling leave all records unchanged',async()=>{
 const f=await fixture(),a=await preview(f);
 expect(a).toMatchObject({title:'Loops',notes:1,attempts:2,evaluations:2,openQuests:1,completedQuests:1,retainedXp:50});
 // Cancel is navigation only: no destructive API call.
 expect(await preview(f)).toEqual(a);
 expect(await count('xp_events',f.user)).toBe(1);
});
it('confirmed deletion cascades study data, cancels open quests and retains completion/XP/progress',async()=>{
 const f=await fixture();await remove(f);
 for(const t of ['topics','reference_notes','attempts','evaluations'])expect(await count(t,f.user)).toBe(0);
 const q=(await db.query<any>('select id,status,topic_id,qualifying_attempt_id,completed_at from quests where user_id=$1',[f.user])).rows;
 expect(q.find(x=>x.id===f.open)).toMatchObject({status:'cancelled',topic_id:null,qualifying_attempt_id:null,completed_at:null});
 const done=q.find(x=>x.id===f.done);expect(done).toMatchObject({status:'completed',topic_id:null,qualifying_attempt_id:null});expect(new Date(done.completed_at).toISOString()).toBe('2026-11-28T12:00:00.000Z');
 expect((await db.query<any>('select xp_amount from xp_events where user_id=$1',[f.user])).rows[0].xp_amount).toBe(50);
 expect((await db.query<any>('select xp_total,streak_count,last_qualified_date from user_progress where user_id=$1',[f.user])).rows[0]).toMatchObject({xp_total:50,streak_count:3});
 expect(await count('evaluation_usage',f.user)).toBe(1);
 await expect(remove(f)).rejects.toMatchObject({code:'PT404'});
});
it('foreign and missing topics are indistinguishable and never mutate the owner data',async()=>{
 const f=await fixture(),other=await fixture(),a=await preview(f);
 await expect(remove({...f,user:other.user})).rejects.toMatchObject({code:'PT404'});
 await expect(preview({...f,user:other.user})).rejects.toMatchObject({code:'PT404'});
 await expect(remove({...f,topic:randomUUID()})).rejects.toMatchObject({code:'PT404'});
 expect(await preview(f)).toEqual(a);
});
it('a renamed topic requires fresh confirmation',async()=>{
 const f=await fixture();await db.query("update topics set title='New name' where id=$1",[f.topic]);
 await expect(remove(f)).rejects.toMatchObject({code:'PT409'});
 expect(await count('attempts',f.user)).toBe(2);await remove(f,'New name');
});
it('failure during deletion rolls back quest cancellation and all cascades',async()=>{
 const f=await fixture();
 await db.exec("create function public.reject_test_delete() returns trigger language plpgsql as $$begin raise exception 'test failure';end;$$;create trigger zz_test_failure after delete on public.topics for each row execute function public.reject_test_delete();");
 try{await expect(remove(f)).rejects.toThrow('test failure');expect((await preview(f)).openQuests).toBe(1);expect(await count('attempts',f.user)).toBe(2);}finally{await db.exec('drop trigger zz_test_failure on public.topics;drop function public.reject_test_delete();');}
});
it('parent subject deletion preserves rewards too; account deletion removes them',async()=>{
 const f=await fixture();await db.query('delete from subjects where id=$1',[f.subject]);
 expect(await count('xp_events',f.user)).toBe(1);expect(await count('quests',f.user)).toBe(2);
 await db.query('delete from auth.users where id=$1',[f.user]);
 for(const t of ['quests','xp_events','user_progress','evaluation_usage'])expect(await count(t,f.user)).toBe(0);
});
it('browser roles cannot bypass deletion or forge rewards',async()=>{
 const r=await db.query<any>("select has_table_privilege('authenticated','topics','delete') topic,has_table_privilege('authenticated','subjects','delete') subject,has_table_privilege('authenticated','quests','update') quest,has_table_privilege('authenticated','xp_events','insert') xp,has_function_privilege('authenticated','delete_topic_confirmed(uuid,uuid,text)','execute') rpc,has_function_privilege('anon','topic_deletion_preview(uuid,uuid)','execute') preview");
 expect(r.rows[0]).toEqual({topic:false,subject:false,quest:false,xp:false,rpc:false,preview:false});
});
it('quest and XP ownership plus one reward per quest are enforced',async()=>{
 const f=await fixture(),o=await fixture();
 await expect(db.query('insert into xp_events(user_id,quest_id,xp_amount) values($1,$2,50)',[f.user,f.done])).rejects.toMatchObject({code:'23505'});
 await expect(db.query('insert into xp_events(user_id,quest_id,xp_amount) values($1,$2,50)',[o.user,f.open])).rejects.toMatchObject({code:'23503'});
 await expect(db.query("insert into quests(user_id,topic_id,quest_date) values($1,$2,current_date)",[o.user,f.topic])).rejects.toMatchObject({code:'23503'});
});
it('RLS exposes only the signed-in students quest/reward/progress records',async()=>{
 const f=await fixture();await fixture();
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[f.user]);
 await db.exec('set role authenticated');
 try{
  for(const t of ['quests','xp_events','user_progress']){
   const rows=(await db.query<any>('select user_id from '+t)).rows;expect(rows.length).toBeGreaterThan(0);expect(rows.every(x=>x.user_id===f.user)).toBe(true);
  }
 }finally{await db.exec('reset role');}
});
it('the server role can execute the entire protected deletion without database-owner privileges',async()=>{
 const f=await fixture();
 await db.exec('set role service_role');
 try{
  expect((await preview(f)).retainedXp).toBe(50);
  await remove(f);
  expect(await count('attempts',f.user)).toBe(0);
  expect(await count('xp_events',f.user)).toBe(1);
  expect(await count('user_progress',f.user)).toBe(1);
 }finally{await db.exec('reset role');}
});

