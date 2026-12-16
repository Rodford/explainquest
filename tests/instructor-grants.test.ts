import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';

it('only a trusted grant enables instructor access and revocation affects the current session', async () => {
  const db = new PGlite();
  const student = randomUUID(), instructor = randomUUID();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema public,auth to anon,authenticated,service_role;`);
    for (const file of (await readdir('supabase/migrations')).filter(f => f.endsWith('.sql')).sort()) {
      await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
    }
    await db.query('insert into auth.users values ($1),($2)', [student, instructor]);
    await db.exec('set role service_role');
    await db.query('insert into instructor_grants(user_id) values ($1) on conflict do nothing', [instructor]);
    await db.exec('reset role; set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [student]);
    const visible = () => db.query('select user_id from instructor_grants');
    expect((await visible()).rows).toEqual([]);
    await expect(db.query('insert into instructor_grants(user_id) values ($1)', [student])).rejects.toMatchObject({code:'42501'});
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [instructor]);
    expect((await visible()).rows).toEqual([{user_id:instructor}]);
    await expect(db.exec('delete from instructor_grants')).rejects.toMatchObject({code:'42501'});
    await db.exec('reset role; set role service_role');
    await db.query('delete from instructor_grants where user_id=$1', [instructor]);
    await db.exec('reset role; set role authenticated');
    expect((await visible()).rows).toEqual([]);
    await db.exec('reset role; set role anon');
    await expect(visible()).rejects.toMatchObject({code:'42501'});
  } finally { await db.close(); }
}, 30000);
