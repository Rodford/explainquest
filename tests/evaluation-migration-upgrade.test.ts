import {expect,it} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
it('EXQ-102/103: upgrading preserves legacy feedback and enforces the contract for new writes',async()=>{
 const db=new PGlite();
 try{
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,public to anon,authenticated,service_role;");
  const migrations=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort();
  for(const file of migrations.filter(f=>!f.includes('exq102_')&&!f.includes('exq103_')))await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
  const user=randomUUID(),subject=randomUUID(),topic=randomUUID();
  await db.query('insert into auth.users(id) values($1)',[user]);
  await db.query('insert into subjects(id,user_id,name) values($1,$2,$3)',[subject,user,'Upgrade']);
  await db.query('insert into topics(id,user_id,subject_id,title) values($1,$2,$3,$4)',[topic,user,subject,'Legacy']);
  const payload={topicId:topic,requestKey:randomUUID(),explanation:'Legacy explanation',difficulty:'beginner',priorAttemptId:null};
  const reserved=(await db.query<any>('select reserve_attempt($1,$2::jsonb) r',[user,JSON.stringify(payload)])).rows[0].r;
  const legacy={strengths:[],gaps:['More notes'],summary:'Historical zero',followUpQuestion:'More context?',matchScore:0,needsMoreContext:true};
  await db.query('select complete_attempt($1,$2::jsonb,$3,$4)',[reserved.attempt.id,JSON.stringify(legacy),'legacy-model',reserved.attempt.token]);
  const before=(await db.query('select * from evaluations')).rows;
  for(const file of migrations.filter(f=>f.includes('exq102_')||f.includes('exq103_')))await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
  expect((await db.query('select * from evaluations')).rows).toEqual(before);
  const next=(await db.query<any>('select reserve_attempt($1,$2::jsonb) r',[user,JSON.stringify({...payload,requestKey:randomUUID()})])).rows[0].r;
  await expect(db.query('select complete_attempt($1,$2::jsonb,$3,$4)',[next.attempt.id,JSON.stringify(legacy),'legacy-model',next.attempt.token])).rejects.toMatchObject({code:'23514'});
  await db.query('select complete_attempt($1,$2::jsonb,$3,$4)',[next.attempt.id,JSON.stringify({...legacy,matchScore:null}),'fixture',next.attempt.token]);
  expect((await db.query<any>('select match_score from evaluations where attempt_id=$1',[next.attempt.id])).rows[0].match_score).toBeNull();
 }finally{await db.close();}
},30000);
