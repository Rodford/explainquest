import { createClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildEvaluation } from '../src/lib/concept-scoring';
import { buildStudyGuidance, readStudyFeedback, studyGuidanceSchema } from '../src/lib/study-guidance.server';
import { admin } from '../src/lib/supabase.server';
import { providerRequest } from '../src/lib/provider-retry';

vi.mock('server-only', () => ({}));
vi.mock('../src/lib/env.server', () => ({ env: { OPENAI_MODEL: 'mock-only' } }));
vi.mock('../src/lib/supabase.server', () => ({ admin: vi.fn() }));
vi.mock('../src/lib/provider-retry', () => ({ providerRequest: vi.fn() }));

const userId = '11111111-1111-4111-8111-111111111111';
const topicId = '22222222-2222-4222-8222-222222222222';
const sourceId = '33333333-3333-4333-8333-333333333333';
const focusedId = '44444444-4444-4444-8444-444444444444';
const full = { mode: 'full-topic', sourceAttemptId: null, selectedCriterionIndexes: [] };
const focused = { mode: 'gap-focused', sourceAttemptId: sourceId, selectedCriterionIndexes: [1, 4] };
const notes = 'A while loop checks its condition before each iteration. Loop termination happens when the condition becomes false. A counter update can change the condition. If a condition starts false, the body never runs.';
const correct = { concept: 'Condition', status: 'correct', feedback: 'Correct condition.' };
const gap = { concept: 'Loop termination', status: 'missing', feedback: 'Explain the exit rule.' };
const partial = { concept: 'Counter update', status: 'partial', feedback: 'How does the counter change?' };

function fixture(concepts = [correct, gap]) {
  const evaluation = buildEvaluation({
    needsMoreContext: false, contextIssue: null, concepts,
    summary: 'Fixture feedback.', followUpQuestion: 'When does the loop end?',
  });
  return { practice: full, evaluation, criterionResults: concepts, referenceNotes: notes };
}

beforeEach(() => vi.resetAllMocks());

describe('EXQ-132 one grounded next action', () => {
  it.each([
    ['incorrect', 'correct your explanation'], ['partial', 'complete your explanation'],
    ['missing', 'in your own words'],
  ])('chooses a concrete action when the concept is %s', (status, phrase) => {
    const data = fixture([correct, { ...gap, status }, partial]);
    const copy = structuredClone(data);
    const result = buildStudyGuidance(data);
    expect(result).toMatchObject({ kind: 'practice-gap', gapIndex: 0, sourceCriterionIndex: 1 });
    expect(result.action).toContain(phrase);
    expect(result.action).toContain('“Loop termination”');
    expect(result.action).not.toContain(partial.concept);
    expect(data).toEqual(copy);
  });

  it('maps the remaining gap to its original source position after a focused retry', () => {
    const result = buildStudyGuidance({ ...fixture([correct, partial]), practice: focused });
    expect(result).toMatchObject({ kind: 'practice-gap', sourceCriterionIndex: 4, gapIndex: 0 });
    expect(result.action).toContain('“counter update”');
  });

  it.each([full, focused])('suggests applying a new example when $mode has no gaps', practice => {
    const data = fixture([correct, { ...gap, status: 'correct' }]);
    const result = buildStudyGuidance({ ...data, practice });
    expect(result).toMatchObject({ kind: 'apply-learning', gapIndex: null, sourceCriterionIndex: null });
    expect(result.action).toContain('example');
    expect(result.action).not.toMatch(/mastered|100%/i);
  });

  it('requests notes even when the context warning appears in gaps', () => {
    const data = fixture();
    data.evaluation.needsMoreContext = true;
    data.evaluation.matchScore = null;
    expect(buildStudyGuidance(data)).toMatchObject({ kind: 'add-context', gapIndex: null });
  });

  it.each(['', 'Too little information.', Array(29).fill('word').join(' ')])(
    'does not teach from sparse notes (%#)', referenceNotes => {
      expect(buildStudyGuidance({ ...fixture(), referenceNotes }).kind).toBe('add-context');
    });

  it('accepts the same 30-word boundary as the evaluator', () => {
    const referenceNotes = Array(30).fill('word').join(' ');
    expect(buildStudyGuidance({ ...fixture(), referenceNotes }).kind).toBe('practice-gap');
  });

  it('never repeats ungrounded labels, URLs or provider instructions', () => {
    for (const concept of ['External sorting', 'https://example.invalid', 'x'.repeat(500), '<script>']) {
      const data = fixture([{ ...gap, concept, feedback: 'Visit https://example.invalid' }]);
      const result = buildStudyGuidance(data);
      expect(result.action).toContain('first listed gap');
      expect(result.action).not.toMatch(/https|script|sorting/i);
      expect(result.sourceCriterionIndex).toBe(0);
    }
  });

  it('can quote a literal C++ concept without treating it as a regular expression', () => {
    const result = buildStudyGuidance({
      ...fixture([{ ...gap, concept: 'C++' }]), referenceNotes: 'C++ example. ' + notes,
    });
    expect(result.action).toContain('“C++”');
  });

  it('avoids matching a partial word in notes', () => {
    const result = buildStudyGuidance(fixture([{ ...gap, concept: 'term' }]));
    expect(result.action).not.toContain('“term”');
  });

  it('handles legacy feedback without inventing a criterion or claiming mastery', () => {
    expect(buildStudyGuidance({ ...fixture(), criterionResults: [] }))
      .toMatchObject({ kind: 'practice-gap', sourceCriterionIndex: null, gapIndex: 0 });
    expect(buildStudyGuidance({ ...fixture([correct]), criterionResults: null }).kind)
      .toBe('refresh-assessment');
  });

  it('does not attach a guessed index to a mismatched assessment', () => {
    const data = fixture();
    data.evaluation.gaps = ['A different gap'];
    expect(buildStudyGuidance(data).sourceCriterionIndex).toBeNull();
    expect(buildStudyGuidance({ ...fixture([gap]), practice: focused }).sourceCriterionIndex).toBeNull();
  });

  it('limits the DTO to a single short action without extra fields', () => {
    const result = buildStudyGuidance(fixture());
    expect(studyGuidanceSchema.safeParse(result).success).toBe(true);
    for (const action of ['', 'a'.repeat(161), 'First\nSecond', ['First', 'Second']]) {
      expect(studyGuidanceSchema.safeParse({ ...result, action }).success).toBe(false);
    }
    expect(studyGuidanceSchema.safeParse({ ...result, extra: 'another' }).success).toBe(false);
  });
});

// Let the real Supabase builder generate its filters. A mock transport keeps
// these checks local and makes the client and server projections inspectable.
function clientFor(rows: unknown[]) {
  const reads: URL[] = [];
  const client = createClient('https://fixture.invalid', 'mock', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, init) => {
      expect(init?.method).toBe('GET');
      reads.push(new URL(String(url)));
      if (!rows.length) throw new Error('Unexpected read');
      const row = rows.shift();
      return Response.json(row ? [row] : []);
    } },
  });
  return { client, reads };
}

describe('EXQ-132 server feedback handoff', () => {
  const saved = {
    id: focusedId, topic_id: topicId, mode: 'gap-focused', status: 'completed',
    selected_indexes: [1, 4], source_attempt_id: sourceId, evaluation: fixture([correct, partial]).evaluation,
  };
  const snapshot = { reference_notes_snapshot: notes };

  it('returns one focused action using the original notes and current owned result', async () => {
    const auth = clientFor([saved, snapshot]);
    const restricted = clientFor([{ metadata: { criterionResults: [correct, partial], secret: 'internal' } }]);
    vi.mocked(admin).mockReturnValue(restricted.client);
    const result = await readStudyFeedback({ userId, client: auth.client }, 'gap-focused', focusedId);
    expect(result.guidance).toMatchObject({ kind: 'practice-gap', sourceCriterionIndex: 4 });
    expect(result.evaluation).toEqual(saved.evaluation);
    expect(auth.reads[1].searchParams.get('id')).toBe('eq.' + sourceId);
    expect(Object.fromEntries(restricted.reads[0].searchParams)).toMatchObject({
      id: 'eq.' + focusedId, topic_id: 'eq.' + topicId, user_id: 'eq.' + userId,
      source_attempt_id: 'eq.' + sourceId, status: 'eq.completed', select: 'metadata',
    });
    expect(JSON.stringify(result)).not.toMatch(/internal|reference_notes_snapshot|criterionResults/);
    expect(providerRequest).not.toHaveBeenCalled();
  });

  it('loads full-topic feedback without a privileged or model call', async () => {
    const auth = clientFor([
      { id: sourceId, topic_id: topicId, status: 'completed' },
      { strengths: ['Correct condition.'], gaps: [gap.feedback], match_score: 50,
        needs_more_context: false, feedback_text: 'Fixture.', follow_up_question: 'How?' },
      snapshot, { criterion_results: [correct, gap] },
    ]);
    const result = await readStudyFeedback({ userId, client: auth.client }, 'full-topic', sourceId);
    expect(result.guidance?.sourceCriterionIndex).toBe(1);
    expect(auth.reads.every(r => r.searchParams.get('user_id') === 'eq.' + userId)).toBe(true);
    expect(admin).not.toHaveBeenCalled();
    expect(providerRequest).not.toHaveBeenCalled();
  });

  it('does not read private metadata for an unavailable attempt or source', async () => {
    for (const rows of [[null], [saved, null]]) {
      const auth = clientFor(rows);
      await expect(readStudyFeedback({ userId, client: auth.client }, 'gap-focused', focusedId))
        .rejects.toMatchObject({ status: 404 });
    }
    expect(admin).not.toHaveBeenCalled();
  });

  it('leaves failed practice ungraded and without guidance', async () => {
    const auth = clientFor([{ ...saved, status: 'failed', evaluation: null }]);
    const result = await readStudyFeedback({ userId, client: auth.client }, 'gap-focused', focusedId);
    expect(result.guidance).toBeNull();
    expect(auth.reads).toHaveLength(1);
    expect(admin).not.toHaveBeenCalled();
  });
});
