import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
const db=new PGlite();
try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,public to anon,authenticated,service_role;
    grant execute on function auth.uid() to anon,authenticated,service_role;`);
  for(const file of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort()) await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
  const results=await db.exec(await readFile('supabase/test-review-queue.sql','utf8'));
  const result=results.at(-1).rows[0].exq31_result;
  await mkdir('docs',{recursive:true});
  await writeFile('docs/EXQ-31-local-results.json',JSON.stringify({testedAt:new Date().toISOString(),engine:'PGlite embedded PostgreSQL; hosted benchmark is authoritative',...result},null,2)+'\n');
  console.log(JSON.stringify({status:result.status,checks:result.checks,samples:result.samples.map(s=>({planning_ms:s.planning_ms,execution_ms:s.execution_ms}))},null,2));
}finally{await db.close();}
