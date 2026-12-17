import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cases, criteria, invalidSelections, notes } from './fixtures/practice/targeted-cases';
import { buildEvaluation } from '../src/lib/concept-scoring';
import { conceptPersistence } from '../src/lib/evaluation-persistence';
import { providerRequest } from '../src/lib/provider-retry';
import { evaluateTargetedPractice } from '../src/lib/targeted-evaluation.server';
import { submitFocusedPractice } from '../src/lib/practice-persistence.server';
import { readStudyFeedback, studyGuidanceSchema } from '../src/lib/study-guidance.server';

vi.mock('server-only', () => ({}));
vi.mock('../src/lib/env.server', () => ({
  env: { OPENAI_API_KEY: 'unused', OPENAI_MODEL: 'fixture-model' },
}));
vi.mock('../src/lib/provider-retry', () => ({ providerRequest: vi.fn() }));
vi.mock('../src/lib/supabase.server', () => ({ admin: () => server }));

const db = new PGlite();
const owner = randomUUID(), topic = randomUUID();
const provider = vi.mocked(providerRequest);

// Translate only the reads and the two RPCs used here. Use the real Supabase
// request builder and execute each operation locally under its database role.
function client(role: 'authenticated' | 'service_role', userId = owner) {
  return createClient('https://local-test.invalid', 'fixture', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, init) => {
      const { pathname, searchParams } = new URL(String(url));
      const resource = pathname.split('/').pop();
      try {
        const payload = await db.transaction(async tx => {
          await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [userId]);
          await tx.exec('set local role ' + role);
          if (init?.method === 'POST' && pathname.includes('/rpc/')) {
            const p = JSON.parse(String(init.body));
            if (resource === 'reserve_focused_attempt') {
              const result = await tx.query<{ work: unknown }>(
                'select reserve_focused_attempt($1,$2,$3,$4,$5::integer[],$6) work',
                [p.p_user_id,p.p_topic_id,p.p_request_key,p.p_source_id,p.p_indexes,p.p_explanation]);
              return result.rows[0].work;
            }
            if (resource === 'finish_focused_attempt') {
              await tx.query('select finish_focused_attempt($1,$2,$3,$4::jsonb,$5::jsonb)',
                [p.p_user_id,p.p_id,p.p_token,p.p_evaluation && JSON.stringify(p.p_evaluation),
                 p.p_metadata && JSON.stringify(p.p_metadata)]);
              return null;
            }
          }
          const fields = searchParams.get('select') ?? '';
          if (init?.method !== 'GET' || !resource ||
              !['attempts','evaluations','focused_attempts'].includes(resource) ||
              !/^[a-z_,]+$/.test(fields)) throw new Error('Unexpected local request');
          const args: string[] = [], conditions: string[] = [];
          for (const [key, value] of searchParams) {
            if (key === 'select') continue;
            if (!/^[a-z_]+$/.test(key) || !value.startsWith('eq.')) throw new Error('Unexpected filter');
            args.push(value.slice(3));
            conditions.push(key + '=$' + args.length);
          }
          return (await tx.query('select ' + fields + ' from ' + resource +
            ' where ' + conditions.join(' and '), args)).rows;
        });
        return Response.json(payload);
      } catch (error) {
        if (!(error instanceof Error) || !('code' in error)) throw error;
        return Response.json({ code: error.code, message: error.message }, { status: 400 });
      }
    } },
  });
}
const server = client('service_role');
function session(userId = owner) { return { userId, client: client('authenticated', userId) }; }
const hooks = { beforeRetry: async () => { throw new Error('Unexpected provider retry'); } };

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
  `);
  for (const file of (await readdir('supabase/migrations')).filter(f => f.endsWith('.sql')).sort()) {
    await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
  }
  await db.query('insert into auth.users values ($1)', [owner]);
  await db.query("insert into subjects(id,user_id,name) values($1,$1,'CS')", [owner]);
  await db.query("insert into topics(id,user_id,subject_id,title) values($1,$2,$2,'Loops')", [topic,owner]);
  await db.query('insert into reference_notes(user_id,topic_id,content) values ($1,$2,$3)', [owner,topic,notes]);
}, 30000);
afterAll(() => db.close());
beforeEach(async () => {
  vi.resetAllMocks();
  await db.exec('delete from evaluation_usage');
  await db.query('update reference_notes set content=$1 where topic_id=$2', [notes,topic]);
});

function submission(sourceAttemptId: string, selectedCriterionIndexes = [1], explanation: string = cases[0].answer) {
  return {
    input: { topicId: topic, requestKey: randomUUID(), explanation, difficulty: 'beginner', priorAttemptId: null },
    practice: { mode: 'gap-focused', sourceAttemptId, selectedCriterionIndexes },
  };
}

async function seed(concepts = criteria, insufficient = false) {
  const input = { topicId: topic, requestKey: randomUUID(), difficulty: 'beginner',
    priorAttemptId: null, explanation: 'The loop checks a condition before each pass.' };
  const row = await db.query<{ a: { id: string; token: string } }>(
    "select reserve_attempt($1,$2::jsonb)->'attempt' a", [owner,JSON.stringify(input)]);
  const { id, token } = row.rows[0].a;
  const raw = {
    concepts, needsMoreContext: insufficient, contextIssue: insufficient ? 'Add more notes.' : null,
    summary: 'Original feedback.', followUpQuestion: 'How would you explain the stopping rule?',
  };
  const result = { ...buildEvaluation(raw), persistence: conceptPersistence(raw, 'source-fixture') };
  await db.query("select complete_attempt($1,$2::jsonb,'source-fixture',$3)", [id,JSON.stringify(result),token]);
  return id;
}

function reply(assessments: { id: number; status: string; feedback: string }[]) {
  const payload = { assessments, summary: 'Focused feedback.', followUpQuestion: 'How would you apply this?' };
  provider.mockResolvedValueOnce(Response.json({
    status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(payload) }] }],
  }));
}
function sent(index = 0) {
  return JSON.parse(JSON.parse(String(provider.mock.calls[index][1].body)).input);
}
async function focusedCount(source: string) {
  return (await db.query<{ n: number }>(
    'select count(*)::int n from focused_attempts where source_attempt_id=$1', [source])).rows[0].n;
}

it.each(cases)('$status → $score% on termination after reload', async fixture => {
  const source = await seed();
  const before = await readStudyFeedback(session(), 'full-topic', source);
  expect(before.evaluation?.matchScore).toBe(38);
  const body = submission(source, [1], fixture.answer);
  reply([{ id: 1, status: fixture.status, feedback: fixture.feedback }]);
  const saved = await submitFocusedPractice(session(), body);
  expect(sent().rubric).toEqual([{ id: 1, concept: 'Loop termination' }]);
  expect(sent().explanation).toBe(fixture.answer);
  const reloaded = await readStudyFeedback(session(), 'gap-focused', saved.attemptId);
  expect(reloaded.practice).toEqual(body.practice);
  expect(reloaded.evaluation).toEqual(saved.evaluation);
  expect(reloaded.evaluation?.matchScore).toBe(fixture.score);
  const guidance = studyGuidanceSchema.parse(reloaded.guidance);
  expect(guidance.kind).toBe(fixture.kind);
  if (guidance.kind === 'practice-gap') {
    expect(guidance.sourceCriterionIndex).toBe(1);
    expect(reloaded.evaluation?.gaps[guidance.gapIndex]).toBe(fixture.feedback);
    expect(guidance.action).toContain('Loop termination');
  } else {
    expect(reloaded.evaluation?.gaps).toEqual([]);
    expect(guidance.sourceCriterionIndex).toBeNull();
  }
  expect(await readStudyFeedback(session(), 'full-topic', source)).toEqual(before);
  expect(provider).toHaveBeenCalledTimes(1);
});

it('changes unselected concepts without changing the focused rubric, score or advice', async () => {
  const a = await seed();
  const b = await seed(criteria.map((c, i) => i === 1 ? c : { ...c, status: 'correct' }));
  const fullA = await readStudyFeedback(session(), 'full-topic', a);
  const fullB = await readStudyFeedback(session(), 'full-topic', b);
  expect([fullA.evaluation?.matchScore, fullB.evaluation?.matchScore]).toEqual([38, 75]);
  const partial = cases[1];
  const results = [];
  for (const id of [a, b]) {
    reply([{ id: 1, status: partial.status, feedback: partial.feedback }]);
    const saved = await submitFocusedPractice(session(), submission(id, [1], partial.answer));
    const result = await readStudyFeedback(session(), 'gap-focused', saved.attemptId);
    expect(result.practice.sourceAttemptId).toBe(id);
    expect(result.evaluation?.matchScore).toBe(50);
    results.push(result.guidance);
  }
  expect(sent(0)).toEqual(sent(1));
  expect(results[0]).toEqual(results[1]);
  expect(provider).toHaveBeenCalledTimes(2);
});

it('retains [1, 3], scores 75%, and targets only the remaining counter gap on replay', async () => {
  const source = await seed();
  await db.query("update reference_notes set content='Edited after submission' where topic_id=$1", [topic]);
  const body = submission(source, [3, 1], 'It exits when false. The counter changes.');
  const feedback = 'Explain how the counter moves toward the stopping value.';
  reply([{ id: 2, status: 'partial', feedback }, { id: 1, status: 'correct', feedback: cases[0].feedback }]);
  const saved = await submitFocusedPractice(session(), body);
  expect(sent().referenceNotes).toBe(notes);
  expect(sent().rubric).toEqual([{ id: 1, concept: 'Loop termination' }, { id: 2, concept: 'Counter update' }]);
  const result = await readStudyFeedback(session(), 'gap-focused', saved.attemptId);
  expect(result).toMatchObject({
    practice: { mode: 'gap-focused', sourceAttemptId: source, selectedCriterionIndexes: [1, 3] },
    evaluation: { matchScore: 75, gaps: [feedback] },
    guidance: { kind: 'practice-gap', gapIndex: 0, sourceCriterionIndex: 3 },
  });
  expect(result.guidance?.action).toContain('counter update');
  expect(result.guidance?.action).not.toContain('Loop termination');
  const replay = await submitFocusedPractice(session(), {
    ...body, practice: { ...body.practice, selectedCriterionIndexes: [1, 3] },
  });
  expect(replay).toEqual({ ...saved, cached: true });
  await expect(submitFocusedPractice(session(), {
    ...body, practice: { ...body.practice, selectedCriterionIndexes: [3] },
  })).rejects.toMatchObject({ status: 409 });
  expect(await focusedCount(source)).toBe(1);
  expect(provider).toHaveBeenCalledTimes(1);
});

it.each(invalidSelections)('rejects $reason without grading or saving a new attempt', async ({ indexes }) => {
  const source = await seed();
  const body = submission(source, indexes);
  expect(await evaluateTargetedPractice(session(), body, hooks)).toEqual({ outcome: 'invalid-selection' });
  await expect(submitFocusedPractice(session(), body)).rejects.toMatchObject({ status: 400 });
  expect(await focusedCount(source)).toBe(0);
  expect(provider).not.toHaveBeenCalled();
});

it('returns a transfer exercise when the saved full topic has no gaps', async () => {
  const source = await seed(criteria.map(c => ({ ...c, status: 'correct' })));
  const body = submission(source, []);
  expect(await evaluateTargetedPractice(session(), body, hooks)).toEqual({ outcome: 'no-remaining-gaps' });
  const result = await readStudyFeedback(session(), 'full-topic', source);
  expect(result).toMatchObject({ evaluation: { matchScore: 100, gaps: [] },
    guidance: { kind: 'apply-learning', sourceCriterionIndex: null } });
  await expect(submitFocusedPractice(session(), body)).rejects.toMatchObject({ status: 400 });
  expect(await focusedCount(source)).toBe(0);
  expect(provider).not.toHaveBeenCalled();
});

it('requests better notes for an unassessed source and never records a numeric grade', async () => {
  await db.query("update reference_notes set content='Loop.' where topic_id=$1", [topic]);
  const source = await seed([], true);
  const body = submission(source);
  expect(await evaluateTargetedPractice(session(), body, hooks)).toMatchObject({
    outcome: 'insufficient-context', evaluation: { needsMoreContext: true, matchScore: null },
  });
  expect(await readStudyFeedback(session(), 'full-topic', source)).toMatchObject({
    evaluation: { matchScore: null }, guidance: { kind: 'add-context', sourceCriterionIndex: null },
  });
  // EXQ-131 reserves only assessed sources, so the write boundary returns
  // a generic unavailable response. Feedback above supplies the exact reason.
  await expect(submitFocusedPractice(session(), body)).rejects.toMatchObject({ status: 404 });
  expect(await focusedCount(source)).toBe(0);
  expect(provider).not.toHaveBeenCalled();
});

it('does not expose focused feedback or advice to a second student', async () => {
  const source = await seed();
  reply([{ id: 1, status: 'correct', feedback: cases[0].feedback }]);
  const saved = await submitFocusedPractice(session(), submission(source));
  const outsider = session(randomUUID());
  await expect(readStudyFeedback(outsider, 'gap-focused', saved.attemptId)).rejects.toMatchObject({ status: 404 });
  await expect(submitFocusedPractice(outsider, submission(source))).rejects.toMatchObject({ status: 404 });
  expect(provider).toHaveBeenCalledTimes(1);
});

it('keeps the failed state ungraded and without guidance when the provider invents an ID', async () => {
  const source = await seed();
  const body = submission(source);
  reply([{ id: 1, status: 'correct', feedback: 'Good.' }, { id: 2, status: 'incorrect', feedback: 'Extra.' }]);
  await expect(submitFocusedPractice(session(), body)).rejects.toMatchObject({ status: 503 });
  const row = await db.query<{ id: string }>(
    'select id from focused_attempts where user_id=$1 and request_key=$2', [owner,body.input.requestKey]);
  expect(row.rows).toHaveLength(1);
  const detail = await readStudyFeedback(session(), 'gap-focused', row.rows[0].id);
  expect(detail).toMatchObject({ status: 'failed', evaluation: null, guidance: null });
  expect(provider).toHaveBeenCalledTimes(1);
});
