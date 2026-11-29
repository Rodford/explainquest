import { PGlite } from '@electric-sql/pglite';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Embedded PostgreSQL: real SQL/constraints/RLS, simulated Supabase auth identity.
// Never connects to or deletes data from a hosted project.
const db = new PGlite();
const results = [];
const tables = ['users','subjects','topics','reference_notes','attempts','evaluations'];
const q = (sql, args = []) => db.query(sql, args);
async function test(name, fn) {
  try { await fn(); results.push({name, status:'PASS'}); console.log(`PASS ${name}`); }
  catch (e) { results.push({name,status:'FAIL',error:e.message}); throw e; }
}
async function denied(sql,args,code) {
  await assert.rejects(q(sql,args), e => e.code === code);
}
async function asUser(id, fn) {
  await q("select set_config('request.jwt.claim.sub', $1, false)",[id]);
  await db.exec('set role authenticated');
  try { return await fn(); } finally { await db.exec('reset role'); }
}
async function subject(user, name='Computer Science') {
  return (await q('insert into subjects(user_id,name) values ($1,$2) returning id',[user,name])).rows[0].id;
}
async function topic(user, subjectId, title='Loops') {
  return (await q('insert into topics(user_id,subject_id,title) values ($1,$2,$3) returning id',[user,subjectId,title])).rows[0].id;
}
async function attempt(user, topicId, prior=null, key=randomUUID()) {
  return (await q(`insert into attempts(user_id,topic_id,explanation_text,difficulty,prior_attempt_id,
    topic_title_snapshot,reference_notes_snapshot,request_key,request_payload)
    values ($1,$2,'A loop repeats instructions.','beginner',$3,'Loops','A loop ends when its condition becomes false.',$4,'{}') returning id`,[user,topicId,prior,key])).rows[0].id;
}
async function evaluation(user, attemptId, score=75) {
  return q(`insert into evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,
    match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version)
    values ($1,$2,'["Repeats instructions"]','["Termination"]','Explain when it ends.','When does it stop?',
    $3,false,'test-rubric-1','[]','test-provider','test-prompt-1') returning id`,[user,attemptId,score]);
}

try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users (id uuid primary key default gen_random_uuid());
    create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;`);
  const existingUser = randomUUID();
  await q('insert into auth.users(id) values ($1)',[existingUser]);
  await test('Migration applies successfully to PostgreSQL',async()=> {
    await db.exec(await readFile(new URL('../supabase/migrations/20261121003747_core_schema_exq27.sql',import.meta.url),'utf8'));
  });
  await test('All six tables have UUID primary keys, timezone timestamps, now() defaults and RLS',async()=> {
    for (const table of tables) {
      const cols = (await q(`select column_name,data_type,column_default,is_nullable from information_schema.columns where table_schema='public' and table_name=$1`,[table])).rows;
      assert.equal(cols.find(c=>c.column_name==='id').data_type,'uuid');
      const pk = (await q(`select a.attname from pg_constraint c join pg_class t on t.oid=c.conrelid
        join pg_attribute a on a.attrelid=t.oid and a.attnum=any(c.conkey)
        where t.oid=($1::regclass) and c.contype='p'`,[`public.${table}`])).rows;
      assert.deepEqual(pk.map(x=>x.attname),['id']);
      for (const name of ['created_at','updated_at']) {
        const col=cols.find(c=>c.column_name===name);
        assert.equal(col.data_type,'timestamp with time zone'); assert.equal(col.column_default,'now()'); assert.equal(col.is_nullable,'NO');
      }
      assert.equal((await q('select relrowsecurity from pg_class where oid=$1::regclass',[`public.${table}`])).rows[0].relrowsecurity,true);
    }
  });
  const a=randomUUID(), b=randomUUID();
  await test('Existing auth users are backfilled and new signups create profiles',async()=> {
    await q('insert into auth.users(id) values ($1),($2)',[a,b]);
    assert.equal((await q('select count(*)::int n from users')).rows[0].n,3);
  });
  const sa=await subject(a), sb=await subject(b);
  const ta=await topic(a,sa), tb=await topic(b,sb), ta2=await topic(a,sa,'Recursion');
  await q("insert into reference_notes(user_id,topic_id,content) values ($1,$2,'A loop ends when its condition becomes false.')",[a,ta]);
  const key=randomUUID(), original=await attempt(a,ta,null,key), revision=await attempt(a,ta,original);
  await evaluation(a,original);
  await evaluation(a,revision,100);
  await test('One request key per student, one evaluation per attempt, one notes row per topic',async()=> {
    await assert.rejects(attempt(a,ta,null,key),e=>e.code==='23505');
    await attempt(b,tb,null,key); // another student may independently use the same key
    await assert.rejects(evaluation(a,original),e=>e.code==='23505');
    await denied('insert into reference_notes(user_id,topic_id) values ($1,$2)',[a,ta],'23505');
  });
  await test('Cross-owner and cross-topic relationships are rejected by foreign keys',async()=> {
    await assert.rejects(topic(a,sb),e=>e.code==='23503');
    await denied('insert into reference_notes(user_id,topic_id) values ($1,$2)',[a,tb],'23503');
    await assert.rejects(attempt(a,tb),e=>e.code==='23503');
    await assert.rejects(attempt(b,tb,original),e=>e.code==='23503');
    await assert.rejects(attempt(a,ta2,original),e=>e.code==='23503');
    const other=await attempt(b,tb);
    await assert.rejects(evaluation(a,other),e=>e.code==='23503');
  });
  await test('Invalid statuses, scores and blank study titles are rejected',async()=> {
    await denied("update attempts set status='unknown' where id=$1",[original],'23514');
    await denied('update evaluations set match_score=101 where attempt_id=$1',[original],'23514');
    await denied("update topics set title='   ' where id=$1",[ta],'23514');
    await denied("update evaluations set criterion_results='{}' where attempt_id=$1",[original],'23514');
  });
  await test('Students cannot read, edit or delete another student’s records',async()=> {
    await asUser(b, async()=> {
      for(const table of tables) {
        const owner=table==='users'?'id':'user_id';
        assert.equal((await q(`select * from ${table} where ${owner}=$1`,[a])).rows.length,0);
      }
      assert.equal((await q("update topics set title='Stolen' where id=$1 returning id",[ta])).rows.length,0);
      assert.equal((await q('delete from topics where id=$1 returning id',[ta])).rows.length,0);
      await denied('insert into subjects(user_id,name) values ($1,$2)',[a,'Forged'],'42501');
    });
    assert.equal((await q('select title from topics where id=$1',[ta])).rows[0].title,'Loops');
  });
  await test('Students can manage own study material and profile but cannot forge attempts or feedback',async()=> {
    await asUser(a, async()=> {
      await q("update users set display_name='Student A' where id=$1",[a]);
      await denied('update users set created_at=now() where id=$1',[a],'42501');
      const own=await subject(a,'Temporary');
      await q('delete from subjects where id=$1',[own]);
      await assert.rejects(attempt(a,ta),e=>e.code==='42501');
      await denied("update attempts set explanation_text='Rewritten original' where id=$1",[original],'42501');
      await assert.rejects(evaluation(a,original),e=>e.code==='42501');
      await denied('delete from evaluations where attempt_id=$1',[original],'42501');
    });
  });
  await test('Anonymous access is denied for every core table',async()=> {
    await db.exec('set role anon');
    try { for(const table of tables) await denied(`select * from ${table}`,[],'42501'); }
    finally { await db.exec('reset role'); }
  });
  await test('Snapshots survive notes edits; revisions preserve original text',async()=> {
    await q("update reference_notes set content='Changed notes' where topic_id=$1",[ta]);
    const rows=(await q('select id,prior_attempt_id,explanation_text,reference_notes_snapshot from attempts where topic_id=$1',[ta])).rows;
    assert.equal(rows.find(x=>x.id===revision).prior_attempt_id,original);
    assert.equal(rows.find(x=>x.id===original).explanation_text,'A loop repeats instructions.');
    assert.equal(rows.find(x=>x.id===original).reference_notes_snapshot,'A loop ends when its condition becomes false.');
    await assert.rejects(q('delete from attempts where id=$1',[original]),e=>e.code==='23503');
  });
  await test('updated_at refreshes when a record is edited',async()=> {
    await q("update topics set updated_at='2000-01-01' where id=$1",[ta]);
    assert.equal((await q("select updated_at > '2020-01-01'::timestamptz ok from topics where id=$1",[ta])).rows[0].ok,true);
  });
  await test('Topic deletion cascades through notes, original, revisions and evaluations',async()=> {
    await asUser(a,()=>q('delete from topics where id=$1',[ta]));
    for(const table of ['reference_notes','attempts']) assert.equal((await q(`select * from ${table} where topic_id=$1`,[ta])).rows.length,0);
    assert.equal((await q('select * from evaluations where user_id=$1',[a])).rows.length,0);
    assert.equal((await q('select * from topics where id=$1',[ta2])).rows.length,1);
  });
  await test('Subject deletion cascades to its topic and descendants',async()=> {
    const att=await attempt(a,ta2); await evaluation(a,att);
    await q('delete from subjects where id=$1',[sa]);
    assert.equal((await q('select * from topics where id=$1',[ta2])).rows.length,0);
    assert.equal((await q('select * from attempts where id=$1',[att])).rows.length,0);
    assert.equal((await q('select * from evaluations where attempt_id=$1',[att])).rows.length,0);
  });
  await test('Auth account deletion cascades through all owned core records',async()=> {
    await q('delete from auth.users where id=$1',[b]);
    for(const table of tables) {
      const owner=table==='users'?'id':'user_id';
      assert.equal((await q(`select * from ${table} where ${owner}=$1`,[b])).rows.length,0);
    }
    assert.equal((await q('select * from users where id=$1',[a])).rows.length,1);
  });
} catch(e) { console.error(e); process.exitCode=1; }
finally {
  await mkdir(new URL('../docs/',import.meta.url),{recursive:true});
  await writeFile(new URL('../docs/EXQ-27-test-results.json',import.meta.url),JSON.stringify({
    testedAt:new Date().toISOString(),engine:'PGlite embedded PostgreSQL',
    scope:'Local database integration tests. Supabase Auth and API gateway are simulated, not hosted.',
    results
  },null,2)+'\n');
  await db.close();
}
