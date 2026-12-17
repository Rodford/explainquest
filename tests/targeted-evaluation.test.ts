import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';

vi.mock('server-only', () => ({}));
vi.mock('../src/lib/env.server', () => ({
  env: { OPENAI_API_KEY: 'mock-only', OPENAI_MODEL: 'fixture-model' },
}));
vi.mock('../src/lib/provider-retry', () => ({ providerRequest: vi.fn() }));

import { providerRequest } from '../src/lib/provider-retry';
import { evaluateTargetedPractice, practiceSchema } from '../src/lib/targeted-evaluation.server';
import { evaluationSchema } from '../src/lib/validation';

const userId = '11111111-1111-4111-8111-111111111111';
const topicId = '22222222-2222-4222-8222-222222222222';
const sourceAttemptId = '33333333-3333-4333-8333-333333333333';
const other = '44444444-4444-4444-8444-444444444444';
const notes = 'A while loop checks its condition before each iteration. If the condition is false, the loop exits. The loop body may change a counter to make the condition false. An initially false condition skips the body.';
const attempt = {
  id: sourceAttemptId, user_id: userId, topic_id: topicId, status: 'completed',
  topic_title_snapshot: 'While loops', reference_notes_snapshot: notes, difficulty: 'beginner',
};
const saved = {
  user_id: userId, attempt_id: sourceAttemptId, needs_more_context: false,
  model_identifier: 'source-model', prompt_version: 'old-prompt', rubric_version: 'old-rubric',
  criterion_results: [
    { concept: 'Condition check', status: 'correct', feedback: 'Understood.' },
    { concept: 'Termination', status: 'missing', feedback: 'Explain the exit rule.' },
    { concept: 'Initial false condition', status: 'incorrect', feedback: 'Try again.' },
    { concept: 'Counter update', status: 'partial', feedback: 'Explain the change.' },
  ],
};
const input = {
  topicId, requestKey: other, explanation: 'The loop ends when the condition is false.',
  difficulty: 'intermediate', priorAttemptId: null,
};
const practice = { mode: 'gap-focused', sourceAttemptId, selectedCriterionIndexes: [1] };
const hooks = { beforeRetry: vi.fn(async () => {}) };
const provider = vi.mocked(providerRequest);

// Run the actual Supabase query builder with an in-memory transport. Even an
// incorrectly returned foreign row must be rejected by the server boundary.
function session(source: unknown = attempt, evaluation: unknown = saved) {
  const reads: URL[] = [];
  const client = createClient('https://example.invalid', 'test-only', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (url, init) => {
        expect(init?.method).toBe('GET');
        const query = new URL(String(url));
        reads.push(query);
        const row = query.pathname.endsWith('/attempts') ? source : evaluation;
        return Response.json(row ? [row] : []);
      },
    },
  });
  return { userId, client, reads };
}
function run(indexes = [1], auth = session()) {
  return evaluateTargetedPractice(auth, {
    input, practice: { ...practice, selectedCriterionIndexes: indexes },
  }, hooks);
}
function respond(ids: number[], statuses: string[] = []) {
  const result = {
    assessments: ids.map((id, i) => ({
      id, status: statuses[i] ?? 'correct', feedback: 'Feedback for ' + id,
    })),
    summary: 'Focused practice.', followUpQuestion: 'When does this loop stop?',
  };
  provider.mockResolvedValueOnce(Response.json({
    status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(result) }] }],
  }));
}
beforeEach(() => vi.resetAllMocks());

describe('EXQ-130 focused scoring', () => {
  it.each([
    ['correct', 100], ['partial', 50], ['missing', 0], ['incorrect', 0],
  ] as const)('scores a %s answer using only the requested gap', async (status, score) => {
    respond([1], [status]);
    const result = await run();
    expect(result.outcome).toBe('assessed');
    if (result.outcome !== 'assessed') throw new Error('Expected a scored result');
    expect(result.practice).toEqual(practice);
    expect(result.evaluation.matchScore).toBe(score);
    expect(evaluationSchema.parse(result.evaluation)).toEqual(result.evaluation);
    expect(result.assessedScope).toEqual([
      { sourceIndex: 1, concept: 'Termination', status, feedback: 'Feedback for 1' },
    ]);
    expect(result.sourceVersions).toEqual({
      rubricVersion: 'old-rubric', promptVersion: 'old-prompt', modelIdentifier: 'source-model',
    });
    expect(result.persistence.modelIdentifier).toBe('fixture-model');
    expect(result.persistence.promptVersion).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(result.persistence.criterionResults).toHaveLength(1);
  });

  it('maps nonconsecutive source indexes and reversed provider IDs without mutating inputs', async () => {
    const indexes = [3, 1];
    const original = structuredClone(saved);
    respond([2, 1], ['partial', 'correct']);
    const result = await run(indexes);
    expect(result).toMatchObject({
      outcome: 'assessed', practice: { selectedCriterionIndexes: [1, 3] },
      evaluation: { matchScore: 75 },
      assessedScope: [
        { sourceIndex: 1, concept: 'Termination', status: 'correct' },
        { sourceIndex: 3, concept: 'Counter update', status: 'partial' },
      ],
    });
    expect(indexes).toEqual([3, 1]);
    expect(saved).toEqual(original);
    expect(provider).toHaveBeenCalledTimes(1);
    const [, options, retry] = provider.mock.calls[0];
    expect(retry).toBe(hooks);
    const payload = JSON.parse(String(options.body));
    expect(JSON.parse(payload.input)).toEqual({
      topic: 'While loops', referenceNotes: notes, difficulty: 'beginner',
      explanation: input.explanation,
      rubric: [{ id: 1, concept: 'Termination' }, { id: 2, concept: 'Counter update' }],
    });
  });

  it('leaves the score unchanged when unselected criteria change', async () => {
    const altered = structuredClone(saved);
    altered.criterion_results[0].status = 'missing';
    altered.criterion_results[3].status = 'correct';
    for (const version of [saved, altered]) {
      respond([1], ['partial']);
      expect(await run([2], session(attempt, version))).toMatchObject({
        outcome: 'assessed', evaluation: { matchScore: 50 },
      });
    }
  });

  it('scopes both database reads to the authenticated user and the selected source', async () => {
    const auth = session();
    respond([1]);
    await run([1], auth);
    expect(auth.reads).toHaveLength(2);
    const [a, e] = auth.reads.map(url => Object.fromEntries(url.searchParams));
    expect(a).toMatchObject({
      user_id: 'eq.' + userId, topic_id: 'eq.' + topicId, id: 'eq.' + sourceAttemptId,
      status: 'eq.completed',
    });
    expect(e).toMatchObject({ user_id: 'eq.' + userId, attempt_id: 'eq.' + sourceAttemptId });
  });
});

describe('EXQ-130 guards', () => {
  it.each([[], [1, 1], [-1], [1.5], [4], [20], [0], [0, 1]].map(indexes => ({ indexes })))(
    'rejects selection $indexes without grading', async ({ indexes }) => {
      expect(await run(indexes)).toEqual({ outcome: 'invalid-selection' });
      expect(provider).not.toHaveBeenCalled();
    },
  );

  it.each([
    { label: 'absent attempt', row: null, feedback: saved },
    { label: 'wrong student', row: { ...attempt, user_id: other }, feedback: saved },
    { label: 'wrong topic', row: { ...attempt, topic_id: other }, feedback: saved },
    { label: 'other attempt', row: { ...attempt, id: other }, feedback: saved },
    { label: 'incomplete attempt', row: { ...attempt, status: 'failed' }, feedback: saved },
    { label: 'missing evaluation', row: attempt, feedback: null },
    { label: 'foreign feedback', row: attempt, feedback: { ...saved, user_id: other } },
    { label: 'unrelated feedback', row: attempt, feedback: { ...saved, attempt_id: other } },
  ])('hides an unavailable source ($label)', async ({ row, feedback }) => {
    expect(await run([1], session(row, feedback))).toEqual({ outcome: 'source-unavailable' });
    expect(provider).not.toHaveBeenCalled();
  });

  it('rejects client-injected data and keeps full-topic work out of the focused path', async () => {
    const full = { mode: 'full-topic', sourceAttemptId: null, selectedCriterionIndexes: [] };
    expect(practiceSchema.parse(full)).toEqual(full);
    expect(practiceSchema.safeParse({ ...full, sourceAttemptId }).success).toBe(false);
    for (const raw of [{ input, practice: full }, { input, practice, userId },
      { input, practice: { ...practice, criterionResults: [] } }, { input, practice, notes }]) {
      const auth = session();
      expect(await evaluateTargetedPractice(auth, raw, hooks)).toEqual({ outcome: 'invalid-selection' });
      expect(auth.reads).toHaveLength(0);
    }
    expect(provider).not.toHaveBeenCalled();
  });

  it('distinguishes missing or malformed criteria from no remaining gaps', async () => {
    for (const criterion_results of [[], null, [{}], [saved.criterion_results[1], saved.criterion_results[1]]]) {
      expect(await run([1], session(attempt, {
        ...saved, rubric_version: 'legacy-unversioned', criterion_results,
      }))).toEqual({ outcome: 'criteria-unavailable' });
    }
    const complete = { ...saved, criterion_results: [saved.criterion_results[0]] };
    expect(await run([], session(attempt, complete))).toEqual({ outcome: 'no-remaining-gaps' });
    expect(provider).not.toHaveBeenCalled();
  });

  it('treats insufficient context as unassessed, even with an empty criteria list', async () => {
    for (const auth of [
      session({ ...attempt, reference_notes_snapshot: 'Too short' }),
      session(attempt, { ...saved, needs_more_context: true, criterion_results: [] }),
    ]) {
      expect(await run([1], auth)).toMatchObject({
        outcome: 'insufficient-context', evaluation: { needsMoreContext: true, matchScore: null },
        assessedScope: [],
      });
    }
    expect(provider).not.toHaveBeenCalled();
  });
});

describe('EXQ-130 provider responses', () => {
  it.each([[1], [1, 1], [1, 3], [1, 2, 3], []].map(ids => ({ ids })))(
    'rejects an invalid assessment ID set $ids', async ({ ids }) => {
      respond(ids);
      expect(await run([1, 3])).toEqual({ outcome: 'invalid-assessment' });
    },
  );

  it('rejects an unknown classification', async () => {
    respond([1], ['perfect']);
    expect(await run()).toEqual({ outcome: 'invalid-assessment' });
  });

  it('propagates quota or transport errors without grading or a second call', async () => {
    const error = new Error('Quota exceeded');
    provider.mockRejectedValueOnce(error);
    await expect(run()).rejects.toBe(error);
    expect(provider).toHaveBeenCalledTimes(1);
  });
});
