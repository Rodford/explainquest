import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { afterAll, beforeAll, expect, it } from 'vitest';

const db = new PGlite();
const owner = randomUUID();
const student = randomUUID();
const otherInstructor = randomUUID();

beforeAll(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
  `);
  for (const file of (await readdir('supabase/migrations')).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
  }
  await db.query('insert into auth.users values ($1), ($2), ($3)', [owner, student, otherInstructor]);
  await db.query('insert into public.instructor_grants(user_id) values ($1), ($2)', [owner, otherInstructor]);
}, 30000);

afterAll(() => db.close());

async function signIn(id: string) {
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
}

it('limits class and roster management to the granted owner', async () => {
  await signIn(owner);
  const { rows: [course] } = await db.query<{ id: string }>(
    "insert into classes(name) values ('Biology') returning id"
  );
  const enroll = () => db.query('insert into class_memberships values ($1, $2)', [course.id, student]);
  await enroll();
  await expect(enroll()).rejects.toMatchObject({ code: '23505' });
  await expect(db.query("update classes set instructor_id = $1", [student])).rejects.toMatchObject({ code: '42501' });
  await expect(db.query("update classes set name = '  ' where id = $1", [course.id])).rejects.toMatchObject({ code: '23514' });
  await signIn(otherInstructor);
  expect((await db.query('select * from classes where id=$1', [course.id])).rows).toEqual([]);
  expect((await db.query('select * from class_memberships where class_id=$1', [course.id])).rows).toEqual([]);
  expect((await db.query('delete from class_memberships where class_id=$1 returning *', [course.id])).rows).toEqual([]);
  await signIn(student);
  await expect(db.query("insert into classes(name) values ('New')")).rejects.toMatchObject({ code: '42501' });
  await expect(enroll()).rejects.toMatchObject({ code: '42501' });
  expect((await db.query('select name from classes where id=$1', [course.id])).rows).toEqual([{ name: 'Biology' }]);
});

it('preserves saved text and checks enrollment and instructor grants on each request', async () => {
  await signIn(owner);
  const { rows: [course] } = await db.query<{ id: string }>("insert into classes(name) values ('Art') returning id");
  const { rows: [reading] } = await db.query<{ id: string }>(
    "insert into class_materials(class_id,title,content) values ($1,'Reading','First draft') returning id", [course.id]
  );
  const read = () => db.query('select content from class_materials where id=$1', [reading.id]);
  const edit = (content: string) => db.query('update class_materials set content=$1 where id=$2 returning content', [content, reading.id]);
  await edit('Published text');
  await expect(db.query('update class_materials set class_id=$1 where id=$2', [course.id, reading.id])).rejects.toMatchObject({ code: '42501' });
  await db.query('insert into class_memberships values ($1,$2)', [course.id, student]);
  await signIn(otherInstructor);
  expect((await read()).rows).toEqual([]);
  await signIn(student);
  expect((await read()).rows).toEqual([{ content: 'Published text' }]);
  expect((await edit('Student edit')).rows).toEqual([]);
  await signIn(owner);
  await db.query('delete from class_memberships where class_id=$1 and student_id=$2', [course.id, student]);
  expect((await read()).rows).toEqual([{ content: 'Published text' }]);
  await signIn(student);
  expect((await read()).rows).toEqual([]);
  await db.exec('reset role');
  await db.query('delete from instructor_grants where user_id=$1', [owner]);
  await signIn(owner);
  expect((await edit('Revoked edit')).rows).toEqual([]);
  await expect(db.query('insert into class_memberships values ($1,$2)', [course.id, student])).rejects.toMatchObject({ code: '42501' });
  await db.exec('set role anon');
  await expect(read()).rejects.toMatchObject({ code: '42501' });
});

it('isolates two classes, their rosters and their materials across enrollment changes', async () => {
  const outsider = randomUUID();
  await db.exec('reset role');
  await db.query('insert into auth.users values ($1)', [outsider]);
  await signIn(otherInstructor);
  const { rows: [first, second] } = await db.query<{id: string}>(
    "insert into classes(name) values ('Writing'), ('Design') returning id"
  );
  const { rows: [reading] } = await db.query<{id: string}>(
    "insert into class_materials(class_id,title,content) values ($1,'Essay','Original text') returning id", [first.id]
  );
  const enroll = () => db.query(
    'insert into class_memberships(class_id,student_id) values ($1,$2) on conflict (class_id,student_id) do nothing',
    [first.id, student]
  );
  await enroll();
  await enroll();
  expect((await db.query('select student_id from class_memberships where class_id=$1', [first.id])).rows)
    .toEqual([{ student_id: student }]);
  expect((await db.query("update class_materials set content='Edited' where class_id=$1 and id=$2 returning id",
    [second.id, reading.id])).rows).toEqual([]);
  await signIn(outsider);
  expect((await db.query('select id from classes where id=$1', [first.id])).rows).toEqual([]);
  expect((await db.query('select student_id from class_memberships where class_id=$1', [first.id])).rows).toEqual([]);
  expect((await db.query('select content from class_materials where id=$1', [reading.id])).rows).toEqual([]);
  await signIn(student);
  await expect(db.query("insert into class_materials(class_id,title,content) values ($1,'Extra','Draft')", [first.id]))
    .rejects.toMatchObject({ code: '42501' });
  expect((await db.query('select content from class_materials where id=$1', [reading.id])).rows)
    .toEqual([{ content: 'Original text' }]);
  expect((await db.query('select id from classes where id=$1', [second.id])).rows).toEqual([]);
  await signIn(otherInstructor);
  const remove = () => db.query('delete from class_memberships where class_id=$1 and student_id=$2', [first.id, student]);
  await remove();
  await remove();
  await signIn(student);
  expect((await db.query('select content from class_materials where id=$1', [reading.id])).rows).toEqual([]);
});
