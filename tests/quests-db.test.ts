import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";

const db = new PGlite();
beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
  `);
  for (const file of (await readdir("supabase/migrations")).filter(f => f.endsWith(".sql")).sort()) {
    await db.exec(await readFile("supabase/migrations/" + file, "utf8"));
  }
}, 30000);
afterAll(() => db.close());

async function student(count = 1, zone = "UTC") {
  const id = randomUUID();
  await db.query("insert into auth.users values ($1)", [id]);
  await db.query("update users set timezone=$2 where id=$1", [id, zone]);
  await db.query("insert into subjects(id,user_id,name) values($1,$1,'CS')", [id]);
  await db.query("insert into topics(user_id,subject_id,title) select $1,$1,'Topic '||n from generate_series(1,$2) n", [id, count]);
  return id;
}

type Quest = { id: string; topicId: string; status: string };
type Day = { quests: Quest[]; xp: number; level: number; date: string; timezone: string };
async function day(id: string, at?: string) {
  return (await db.query<{ data: Day }>("select daily_quests($1,coalesce($2::timestamptz,now())) data", [id, at])).rows[0]!.data;
}
it("retains all eight EXQ-29 foundation checks on the migrated schema", async () => {
  const checks = await readFile("supabase/drafts/exq29_integration_tests.sql", "utf8");
  await db.exec("begin");
  try {
    await db.exec(checks);
  } finally {
    await db.exec("rollback");
  }
});

it.each([0,1,2,3,6])("assigns at most three owned topics and reuses the batch for %i topics", async count => {
  const id = await student(count);
  const results = await Promise.all(Array.from({length: 4}, () => day(id)));
  const first = results[0]!;
  expect(first.quests).toHaveLength(Math.min(3,count));
  expect(new Set(first.quests.map(q => q.topicId)).size).toBe(first.quests.length);
  for (const result of results) expect(result).toEqual(first);
  if (count) {
    await db.query("insert into topics(user_id,subject_id,title) values($1,$1,'New')", [id]);
    expect(await day(id)).toEqual(first);
  }
});
