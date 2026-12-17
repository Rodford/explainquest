import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('../src/lib/env.server', () => ({
  env: { OPENAI_API_KEY: 'fixture', OPENAI_MODEL: 'fixture-model' },
}));
vi.mock('../src/lib/provider-retry', () => ({ providerRequest: vi.fn() }));
vi.mock('../src/lib/supabase.server', () => ({ admin: () => ({ rpc }) }));

import { providerRequest } from '../src/lib/provider-retry';
import { readPracticeAttempt, submitFocusedPractice } from '../src/lib/practice-persistence.server';

const db = new PGlite();
const owner = randomUUID(), outsider = randomUUID(), topic = randomUUID(), second = randomUUID();
const feedback = {
  strengths: ['Condition'], gaps: ['Exit', 'Update'], summary: 'Try again.',
  followUpQuestion: 'When does it stop?', needsMoreContext: false, matchScore: 33,
  persistence: {
    rubricVersion: 'original', modelIdentifier: 'fixture', promptVersion: 'fixture',
    criterionResults: [
      { concept: 'Exit', status: 'missing', feedback: 'Explain the exit rule.' },
      { concept: 'Condition', status: 'correct', feedback: 'Correct.' },
      { concept: 'Update', status: 'incorrect', feedback: 'Explain the counter.' },
    ],
  },
};
const base = {
  topicId: topic, requestKey: randomUUID(), difficulty: 'beginner',
  explanation: 'A loop checks its condition.', priorAttemptId: null,
};

async function reserveFull(payload = base) {
  const result = await db.query<{ a: { id: string; token: string } }>(
    "select reserve_attempt($1,$2::jsonb)->'attempt' a", [owner, JSON.stringify(payload)]);
  return result.rows[0].a;
}
async function seedSource() {
  const attempt = await reserveFull({ ...base, requestKey: randomUUID() });
  await db.query("select complete_attempt($1,$2::jsonb,'fixture',$3)",
    [attempt.id, JSON.stringify(feedback), attempt.token]);
  return attempt.id;
}
let source: string, another: string;
beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
  `);
  const files = (await readdir('supabase/migrations')).filter(f => f.endsWith('.sql')).sort();
  const migration = files.find(f => f.includes('exq131_'))!;
  const apply = async (file: string) => db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
  for (const file of files.filter(f => f < migration)) await apply(file);
  await db.query('insert into auth.users values ($1),($2)', [owner, outsider]);
  await db.query("insert into subjects(id,user_id,name) values($1,$1,'CS')", [owner]);
  await db.query("insert into topics(id,user_id,subject_id,title) values($1,$2,$2,'Loops'),($3,$2,$2,'Other')",
    [topic, owner, second]);
  await db.query('insert into reference_notes(user_id,topic_id,content) values ($1,$2,$3)',
    [owner, topic, 'A loop repeats while its condition is true and exits when false. '.repeat(3)]);
  source = await seedSource(); // A real pre-migration attempt.
  for (const file of files.filter(f => f >= migration)) await apply(file);
  another = await seedSource();
}, 30000);
afterAll(() => db.close());
beforeEach(async () => {
  vi.resetAllMocks();
  await db.exec('delete from evaluation_usage');
});

// Local bridges use real PostgreSQL roles, migrations, row policies and RPCs.
async function rpc(name: string, p: Record<string, unknown>) {
  const reserve = name === 'reserve_focused_attempt';
  if (!reserve && name !== 'finish_focused_attempt') throw new Error('Unexpected RPC');
  const args = reserve
    ? [p.p_user_id,p.p_topic_id,p.p_request_key,p.p_source_id,p.p_indexes,p.p_explanation]
    : [p.p_user_id,p.p_id,p.p_token,p.p_evaluation && JSON.stringify(p.p_evaluation),
       p.p_metadata && JSON.stringify(p.p_metadata)];
  try {
    const data = await db.transaction(async tx => {
      await tx.exec('set local role service_role');
      const sql = reserve ? 'select reserve_focused_attempt($1,$2,$3,$4,$5::integer[],$6) as result'
        : 'select finish_focused_attempt($1,$2,$3,$4::jsonb,$5::jsonb) as result';
      return (await tx.query<{ result: unknown }>(sql, args)).rows[0].result;
    });
    return { data, error: null };
  } catch (error) { return { error, data: null }; }
}

function session(userId = owner) {
  const client = createClient('https://fixture.invalid', 'local-only', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async url => {
      const { pathname, searchParams } = new URL(String(url));
      const table = pathname.split('/').pop()!;
      const columns = searchParams.get('select')!;
      if (!['attempts','evaluations','focused_attempts'].includes(table) ||
          !/^[a-z_,]+$/.test(columns)) throw new Error('Unexpected read');
      const args: string[] = [];
      const clauses: string[] = [];
      for (const [key, value] of searchParams) {
        if (key === 'select') continue;
        if (!/^[a-z_]+$/.test(key) || !value.startsWith('eq.')) throw new Error('Invalid filter');
        args.push(value.slice(3));
        clauses.push(key + '=$' + args.length);
      }
      const rows = await db.transaction(async tx => {
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [userId]);
        await tx.exec('set local role authenticated');
        return (await tx.query('select ' + columns + ' from ' + table +
          ' where ' + clauses.join(' and '), args)).rows;
      });
      return Response.json(rows);
    } },
  });
  return { client, userId };
}

function request(indexes = [2, 0]) {
  return {
    input: { ...base, requestKey: randomUUID(), explanation: 'Stop on false. Update the counter.' },
    practice: { mode: 'gap-focused', sourceAttemptId: source, selectedCriterionIndexes: indexes },
  };
}
function grade() {
  const result = {
    assessments: [{ id: 2, status: 'partial', feedback: 'Add detail.' },
                  { id: 1, status: 'correct', feedback: 'Correct exit rule.' }],
    summary: 'One gap remains.', followUpQuestion: 'How does the counter change?',
  };
  vi.mocked(providerRequest).mockResolvedValueOnce(Response.json({
    status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(result) }] }],
  }));
}
async function original() {
  return (await db.query('select a.*,to_jsonb(e) as feedback from attempts a join evaluations e on e.attempt_id=a.id where a.id=$1',[source])).rows;
}

it('preserves a legacy full-topic attempt, its feedback and the review queue', async () => {
  const before = await original();
  const legacy = await readPracticeAttempt(session(), 'full-topic', source);
  expect(legacy).toMatchObject({ practice: { mode: 'full-topic', selectedCriterionIndexes: [],
    sourceAttemptId: null }, evaluation: { matchScore: 33 } });
  grade();
  await submitFocusedPractice(session(), request());
  expect(await original()).toEqual(before);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
  expect((await db.query('select latest_score from review_queue where topic_id=$1',[topic])).rows)
    .toEqual([{ latest_score: 33 }]);
});

it('round trips the scope and feedback and replays reordered selections only once', async () => {
  const body = request();
  grade();
  const result = await submitFocusedPractice(session(), body);
  expect(result).toMatchObject({ cached: false, status: 'completed', evaluation: { matchScore: 75 },
    practice: { mode: 'gap-focused', sourceAttemptId: source, selectedCriterionIndexes: [0,2] } });
  const { cached, ...expected } = result;
  expect(cached).toBe(false);
  expect(await readPracticeAttempt(session(), 'gap-focused', result.attemptId)).toEqual(expected);
  body.practice.selectedCriterionIndexes = [0,2];
  expect(await submitFocusedPractice(session(), body)).toEqual({ ...expected, cached: true });
  expect(providerRequest).toHaveBeenCalledTimes(1);
  expect((await db.query('select count(*)::int n from evaluation_usage')).rows).toEqual([{ n: 1 }]);
});

it('rejects changed criteria, source, topic or explanation under a used key', async () => {
  const body = request();
  grade();
  await submitFocusedPractice(session(), body);
  for (const change of [
    { practice: { ...body.practice, selectedCriterionIndexes: [0] } },
    { practice: { ...body.practice, sourceAttemptId: another } },
    { input: { ...body.input, topicId: second } },
    { input: { ...body.input, explanation: 'Different' } },
  ]) {
    await expect(submitFocusedPractice(session(), { ...body, ...change })).rejects.toMatchObject({ status: 409 });
  }
  expect(providerRequest).toHaveBeenCalledTimes(1);
});

it('blocks cross-mode request key reuse in both directions', async () => {
  const full = request(), focused = request();
  await reserveFull(full.input);
  await expect(submitFocusedPractice(session(), full)).rejects.toMatchObject({ status: 409 });
  grade();
  await submitFocusedPractice(session(), focused);
  await expect(reserveFull(focused.input)).rejects.toMatchObject({ code: '23505' });
});

it('rejects a different owner, topic or incomplete source before charging', async () => {
  const body = request();
  await expect(submitFocusedPractice(session(outsider), body)).rejects.toMatchObject({ status: 404 });
  await expect(submitFocusedPractice(session(), {
    ...body, input: { ...body.input, topicId: second },
  })).rejects.toMatchObject({ status: 404 });
  expect((await db.query('select count(*)::int n from evaluation_usage')).rows).toEqual([{ n: 0 }]);
  const processing = await reserveFull({ ...base, requestKey: randomUUID() });
  body.practice.sourceAttemptId = processing.id;
  await expect(submitFocusedPractice(session(), body)).rejects.toMatchObject({ status: 404 });
  expect(providerRequest).not.toHaveBeenCalled();
});

it('isolates reads with RLS and withholds tokens and write permissions from clients', async () => {
  grade();
  const result = await submitFocusedPractice(session(), request());
  await expect(readPracticeAttempt(session(outsider), 'gap-focused', result.attemptId))
    .rejects.toMatchObject({ status: 404 });
  await db.transaction(async tx => {
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [outsider]);
    await tx.exec('set local role authenticated');
    expect((await tx.query('select id from focused_attempts')).rows).toEqual([]);
  });
  const rights = await db.query(`select
    has_table_privilege('authenticated','focused_attempts','insert') as ins,
    has_table_privilege('authenticated','focused_attempts','update') as upd,
    has_table_privilege('authenticated','focused_attempts','delete') as del,
    has_column_privilege('authenticated','focused_attempts','evaluation_token','select') as token,
    has_table_privilege('anon','focused_attempts','select') as anon,
    has_function_privilege('authenticated','reserve_focused_attempt(uuid,uuid,uuid,uuid,integer[],text)','execute') as reserve,
    has_function_privilege('anon','finish_focused_attempt(uuid,uuid,uuid,jsonb,jsonb)','execute') as finish`);
  expect(rights.rows[0]).toEqual({ ins:false, upd:false, del:false, token:false, anon:false, reserve:false, finish:false });
});

it.each([[], [1], [2,2], [-1], [17]].map(indexes => ({ indexes })))(
  'rejects invalid or resolved indexes $indexes at the database boundary', async ({ indexes }) => {
    await expect(db.query("select reserve_focused_attempt($1,$2,$3,$4,$5::integer[],'Answer')",
      [owner,topic,randomUUID(),source,indexes])).rejects.toMatchObject({ code: '23514' });
    expect((await db.query('select count(*)::int n from evaluation_usage')).rows).toEqual([{ n: 0 }]);
  },
);

it('does not turn forged ownership or quest/revision links into focused submissions', async () => {
  const body = request();
  for (const extra of [{ userId: outsider }, { questId: randomUUID() }, { priorAttemptId: source }]) {
    await expect(submitFocusedPractice(session(), { ...body, input: { ...body.input, ...extra } }))
      .rejects.toMatchObject({ status: 400 });
  }
  expect(providerRequest).not.toHaveBeenCalled();
});

it('rejects stale tokens, incorrect concept mapping, fabricated scores and late completion', async () => {
  const row = await db.query<{ work: { id: string; token: string } }>(
    "select reserve_focused_attempt($1,$2,$3,$4,array[0],'Answer') work",
    [owner,topic,randomUUID(),source]);
  const { id, token } = row.rows[0].work;
  function finish(worker: string, concept: string, score: number) {
    const meta = { ...feedback.persistence, rubricVersion: 'gap-focused-equal-weight-v1',
      criterionResults: [{ concept, status:'correct', feedback:'Correct.' }] };
    const { persistence: _unused, ...result } = feedback;
    return db.query('select finish_focused_attempt($1,$2,$3,$4::jsonb,$5::jsonb)',
      [owner,id,worker,JSON.stringify({ ...result, matchScore:score }),JSON.stringify(meta)]);
  }
  await expect(finish(randomUUID(), 'Exit', 100)).rejects.toMatchObject({ code: '55000' });
  await expect(finish(token, 'Other', 100)).rejects.toMatchObject({ code: '23514' });
  await expect(finish(token, 'Exit', 33)).rejects.toMatchObject({ code: '23514' });
  await finish(token, 'Exit', 100);
  await expect(finish(token, 'Exit', 100)).rejects.toMatchObject({ code: '55000' });
});

it('retains a failed request without a grade and does not charge a duplicate', async () => {
  const body = request();
  vi.mocked(providerRequest).mockRejectedValueOnce(new Error('Offline'));
  await expect(submitFocusedPractice(session(), body)).rejects.toMatchObject({ status: 503 });
  await expect(submitFocusedPractice(session(), body)).rejects.toMatchObject({ status: 409 });
  expect(providerRequest).toHaveBeenCalledTimes(1);
  expect((await db.query('select status,evaluation from focused_attempts where request_key=$1',
    [body.input.requestKey])).rows).toEqual([{ status:'failed', evaluation:null }]);
});

it('honors the existing quota without creating a partial record', async () => {
  const body = request();
  await db.exec('update evaluation_limits set per_minute=1');
  try {
    await db.query('select consume_evaluation_quota($1)',[owner]);
    await expect(submitFocusedPractice(session(), body)).rejects.toMatchObject({ status:429 });
    expect((await db.query('select id from focused_attempts where request_key=$1',[body.input.requestKey])).rows)
      .toEqual([]);
    expect(providerRequest).not.toHaveBeenCalled();
  } finally { await db.exec('update evaluation_limits set per_minute=5'); }
});

it('protects the recorded scope and final result against edits', async () => {
  grade();
  const result = await submitFocusedPractice(session(), request());
  for (const change of ["selected_indexes=array[1]", "evaluation='{}'::jsonb"]) {
    await expect(db.query('update focused_attempts set ' + change + ' where id=$1', [result.attemptId]))
      .rejects.toMatchObject({ code:'23514' });
  }
  expect(await readPracticeAttempt(session(), 'gap-focused', result.attemptId))
    .toMatchObject({ practice:{ selectedCriterionIndexes:[0,2] }, evaluation:{ matchScore:75 } });
});
