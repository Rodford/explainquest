import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { env } from './env.server';
import { persistenceSchema } from './evaluation-persistence';
import {
  buildFixedEvaluation, buildUnassessedRubricEvaluation, createFixedRubric,
  fixedAssessmentProviderSchema, FIXED_ASSESSMENT_PROMPT,
} from './fixed-rubric';
import { requestFixedRubric } from './fixed-rubric-provider.server';
import type { StructuredRequest } from './fixed-rubric-pipeline';
import type { authenticate } from './supabase.server';
import { explanationSchema, uuid } from './validation';

const focusedPractice = z.strictObject({
  mode: z.literal('gap-focused'),
  sourceAttemptId: uuid,
  // [] is allowed through parsing so a completed topic can return no-remaining-gaps.
  selectedCriterionIndexes: z.array(z.number().int().min(0).max(19)).max(20),
});

export const practiceSchema = z.discriminatedUnion('mode', [
  z.strictObject({
    mode: z.literal('full-topic'),
    sourceAttemptId: z.null(),
    selectedCriterionIndexes: z.tuple([]),
  }),
  focusedPractice,
]);

const focusedInput = z.strictObject({
  input: explanationSchema,
  practice: focusedPractice,
});

type Session = Awaited<ReturnType<typeof authenticate>>;
type RetryHooks = Parameters<StructuredRequest>[1];

const instructions = FIXED_ASSESSMENT_PROMPT + `
The rubric contains only selected gaps. Limit all feedback, the summary and
the follow-up question to these concepts. Other material in the notes or
answer must not change the score or introduce additional criteria.`;
const promptVersion = 'sha256:' + createHash('sha256').update(instructions).digest('hex');

// Use the authenticated RLS client. readAttempt does not return the notes
// snapshot, so fetch only the fields needed here and scope both reads.
async function loadSource({ client, userId }: Session, topicId: string, id: string) {
  const attempt = await client.from('attempts')
    .select('id,user_id,topic_id,status,topic_title_snapshot,reference_notes_snapshot,difficulty')
    .eq('user_id', userId).eq('topic_id', topicId).eq('id', id)
    .eq('status', 'completed').maybeSingle();
  if (attempt.error) throw attempt.error;
  const row = attempt.data;
  if (!row || row.user_id !== userId || row.topic_id !== topicId ||
      row.id !== id || row.status !== 'completed') return null;

  const feedback = await client.from('evaluations')
    .select('user_id,attempt_id,needs_more_context,criterion_results,rubric_version,prompt_version,model_identifier')
    .eq('user_id', userId).eq('attempt_id', id).maybeSingle();
  if (feedback.error) throw feedback.error;
  const saved = feedback.data;
  if (!saved || saved.user_id !== userId || saved.attempt_id !== id) return null;
  return { row, saved };
}

/**
 * EXQ-130. Pass the session returned by authenticate(request), never a body
 * field. The caller owns initial quota reservation. This function only reads.
 * The existing full-topic evaluator remains the default submission path.
 */
export async function evaluateTargetedPractice(
  session: Session, raw: unknown, hooks: RetryHooks,
) {
  const parsed = focusedInput.safeParse(raw);
  if (!parsed.success) return { outcome: 'invalid-selection' } as const;
  const { input, practice: requested } = parsed.data;
  const source = await loadSource(session, input.topicId, requested.sourceAttemptId);
  if (!source) return { outcome: 'source-unavailable' } as const;

  const { row, saved } = source;
  const indexes = [...requested.selectedCriterionIndexes].sort((a, b) => a - b);
  const practice = { ...requested, selectedCriterionIndexes: indexes };
  const notes: unknown = row.reference_notes_snapshot;
  if (saved.needs_more_context === true || typeof notes !== 'string' ||
      notes.trim().split(/\s+/).filter(Boolean).length < 30) {
    const evaluation = buildUnassessedRubricEvaluation({
      needsMoreContext: true, concepts: [],
      contextIssue: 'The saved notes do not support a focused assessment.',
      clarificationQuestion: 'Can you add more reference notes and try the full topic again?',
    });
    return { outcome: 'insufficient-context', practice, evaluation, assessedScope: [] } as const;
  }

  const metadata = persistenceSchema.safeParse({
    rubricVersion: saved.rubric_version,
    promptVersion: saved.prompt_version,
    modelIdentifier: saved.model_identifier,
    criterionResults: saved.criterion_results,
  });
  if (!metadata.success || !metadata.data.criterionResults.length ||
      saved.needs_more_context !== false || !row.topic_title_snapshot?.trim() ||
      !explanationSchema.shape.difficulty.safeParse(row.difficulty).success) {
    return { outcome: 'criteria-unavailable' } as const;
  }

  const { criterionResults, ...sourceVersions } = metadata.data;
  const names = criterionResults.map(item => item.concept.trim().toLowerCase().replace(/\s+/g, ' '));
  if (names.includes('') || new Set(names).size !== names.length) {
    return { outcome: 'criteria-unavailable' } as const;
  }
  if (criterionResults.every(item => item.status === 'correct')) {
    return { outcome: 'no-remaining-gaps' } as const;
  }
  if (!indexes.length || new Set(indexes).size !== indexes.length ||
      indexes.some(i => i >= criterionResults.length || criterionResults[i].status === 'correct')) {
    return { outcome: 'invalid-selection' } as const;
  }

  // Source positions are zero-based. The fixed grader requires compact 1..N
  // IDs, even when the student chose nonconsecutive positions such as [1, 4].
  const rubric = createFixedRubric({
    needsMoreContext: false, contextIssue: null, clarificationQuestion: null,
    concepts: indexes.map(i => criterionResults[i].concept),
  });

  let response: unknown;
  try {
    response = await requestFixedRubric({
      name: 'targeted_assessment', instructions, schema: fixedAssessmentProviderSchema,
      input: {
        topic: row.topic_title_snapshot, referenceNotes: notes, difficulty: row.difficulty,
        rubric: rubric.concepts, explanation: input.explanation,
      },
    }, hooks);
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return { outcome: 'invalid-assessment' } as const;
    }
    // Let the existing failure/retry handling see transport and quota errors.
    throw error;
  }

  const assessment = fixedAssessmentProviderSchema.safeParse(response);
  if (!assessment.success || !assessment.data.summary.trim()) {
    return { outcome: 'invalid-assessment' } as const;
  }
  let evaluation;
  try {
    // Verifies the exact ID set before passing selected concepts to buildEvaluation.
    evaluation = buildFixedEvaluation(rubric, assessment.data);
  } catch {
    return { outcome: 'invalid-assessment' } as const;
  }

  const byId = new Map(assessment.data.assessments.map(a => [a.id, a]));
  const results = rubric.concepts.map(({ id, concept }) => {
    const { status, feedback } = byId.get(id)!;
    return { concept, status, feedback };
  });
  const persistence = persistenceSchema.parse({
    rubricVersion: 'gap-focused-equal-weight-v1', promptVersion,
    modelIdentifier: env.OPENAI_MODEL, criterionResults: results,
  });
  const assessedScope = results.map((result, i) => ({ sourceIndex: indexes[i], ...result }));
  return { outcome: 'assessed', practice, evaluation, assessedScope, sourceVersions, persistence } as const;
}
