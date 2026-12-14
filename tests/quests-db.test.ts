import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { explanationSchema } from "@/lib/validation";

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
async function reserve(id: string, topicId: string, questId?: string) {
  const body = explanationSchema.parse({
    topicId, requestKey: randomUUID(), questId, difficulty: "beginner", explanation: "Loops repeat.",
  });
  return (await db.query<{ a: {id: string; token: string} }>(
    "select reserve_attempt($1,$2::jsonb)->'attempt' a", [id, JSON.stringify(body)]
  )).rows[0]!.a;
}
function finish(a: {id: string; token: string}, score: number | null) {
  const feedback = { strengths: [], gaps: [], summary: "Check termination.", followUpQuestion: "When does it stop?",
    matchScore: score, needsMoreContext: score === null };
  return db.query("select complete_attempt($1,$2::jsonb,'fixture',$3)", [a.id, JSON.stringify(feedback), a.token]);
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

it("rejects foreign, mismatched and expired quests and denies direct writes", async () => {
  const id = await student(2), other = await student();
  const [q, second] = (await day(id)).quests;
  const foreign = (await day(other)).quests[0]!;
  const expired = (await day(id, "2001-01-01")).quests[0]!;
  for (const [topic, quest] of [[second!.topicId,q!.id],[foreign.topicId,foreign.id],[q!.topicId,foreign.id],[expired.topicId,expired.id]] as const) {
    await expect(reserve(id, topic, quest)).rejects.toMatchObject({code: "23503"});
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  await db.exec("set role authenticated");
  try {
    expect((await db.query("select distinct user_id from quests")).rows).toEqual([{user_id:id}]);
    for (const sql of ["update quests set status='cancelled'", "delete from xp_events", "update user_progress set xp_total=999", "select daily_quests($1)"]) {
      await expect(db.query(sql, sql.includes("$1") ? [other] : [])).rejects.toMatchObject({code:"42501"});
    }
  } finally { await db.exec("reset role"); }
});

it("excludes failed, unscored, below-threshold and unlinked attempts", async () => {
  const id = await student(), q = (await day(id)).quests[0]!;
  const failed = await reserve(id,q.topicId,q.id);
  await db.query("select fail_evaluation($1,$2)", [failed.id,failed.token]);
  await finish(await reserve(id,q.topicId,q.id), null);
  await finish(await reserve(id,q.topicId,q.id), 69);
  await finish(await reserve(id,q.topicId), 100);
  expect(await day(id)).toMatchObject({xp:0,level:1,quests:[{status:"open"}]});
});

it("rolls back the evaluation and completion if the XP insert fails", async () => {
  const id = await student(), q = (await day(id)).quests[0]!;
  const a = await reserve(id,q.topicId,q.id);
  await db.exec("alter table xp_events add constraint simulate_failure check(false) not valid");
  try {
    await expect(finish(a,90)).rejects.toMatchObject({code:"23514"});
    expect(await day(id)).toMatchObject({xp:0,quests:[{status:"open"}]});
    expect((await db.query("select id from evaluations where attempt_id=$1",[a.id])).rows).toHaveLength(0);
  } finally { await db.exec("alter table xp_events drop constraint simulate_failure"); }
  await finish(a,90);
  expect(await day(id)).toMatchObject({xp:50,quests:[{status:"completed"}]});
});

it("credits once per quest, preserves feedback, levels up at 100 and keeps history", async () => {
  const id = await student(3);
  const today = await day(id);
  const [first,second,third] = today.quests;
  const a = await reserve(id,first!.topicId,first!.id);
  const b = await reserve(id,first!.topicId,first!.id);
  await Promise.all([finish(a,70),finish(b,90),finish(a,70)]);
  expect(await day(id)).toMatchObject({xp:50,level:1});
  expect((await db.query("select follow_up_question from evaluations where attempt_id=$1",[a.id])).rows)
    .toEqual([{follow_up_question:"When does it stop?"}]);
  await finish(await reserve(id,second!.topicId,second!.id),70);
  expect(await day(id)).toMatchObject({xp:100,level:2});
  await finish(await reserve(id,third!.topicId,third!.id),100);
  const future = await day(id,"2099-02-01");
  expect(future).toMatchObject({xp:150,level:2});
  expect(future.quests.every(q => q.status==="open")).toBe(true);
  expect((await day(id)).quests.every(q => q.status==="completed")).toBe(true);
  expect((await db.query("select xp_amount from xp_events where user_id=$1",[id])).rows).toEqual(Array(3).fill({xp_amount:50}));
});

it.each([
  ["America/Chicago","2026-03-08T06:00Z","2026-03-09T05:00Z"],
  ["America/New_York","2026-11-01T04:00Z","2026-11-02T05:00Z"],
  ["Asia/Tokyo","2026-03-07T15:00Z","2026-03-08T15:00Z"],
])("uses actual local midnights in %s", async (zone, start, end) => {
  const id = await student(1,zone);
  const before = (instant: string) => new Date(Date.parse(instant)-1).toISOString();
  const current = await day(id,start);
  expect(current.timezone).toBe(zone);
  expect((await day(id,before(start))).date).not.toBe(current.date);
  expect(await day(id,before(end))).toEqual(current);
  const next = await day(id,end);
  expect(next.date).not.toBe(current.date);
  expect(await day(id,end)).toEqual(next);
});

it("keeps the reward when a timezone change revisits a completed date", async () => {
  const id = await student();
  const original = await day(id);
  const q = original.quests[0]!;
  const a = await reserve(id,q.topicId,q.id);
  await finish(a,70);
  // At 01:00 UTC, Chicago is still on the previous date.
  const at = original.date + "T01:00Z";
  await db.query("update users set timezone='America/Chicago' where id=$1",[id]);
  const previous = await day(id,at);
  expect(previous.date).not.toBe(original.date);
  expect(previous.xp).toBe(50);
  await db.query("update users set timezone='UTC' where id=$1",[id]);
  await finish(a,70);
  expect(await day(id,at)).toMatchObject({xp:50,quests:[{id:q.id,status:"completed"}]});
  await expect(reserve(id,q.topicId,q.id)).rejects.toMatchObject({code:"23503"});
});

it("falls back to UTC and reuses the same calendar date after a zone change", async () => {
  const id = await student(1,"Bad/Zone"), at = "2026-04-02T01:00Z";
  const original = await day(id,at);
  expect(original).toMatchObject({date:"2026-04-02",timezone:"UTC"});
  await db.query("update users set timezone='America/Chicago' where id=$1",[id]);
  expect((await day(id,at)).date).toBe("2026-04-01");
  await db.query("update users set timezone='' where id=$1",[id]);
  expect(await day(id,at)).toEqual(original);
});
