import 'server-only';
import { z } from 'zod';
import { readAttempt } from './attempt-history';
import { HttpError, RateLimitError } from './http';
import { submissionStore } from './store.server';
import { admin, type authenticate } from './supabase.server';
import { evaluateTargetedPractice, practiceSchema } from './targeted-evaluation.server';
import { evaluationSchema, explanationSchema, uuid } from './validation';

type Session = Awaited<ReturnType<typeof authenticate>>;
const envelope = z.strictObject({ input: explanationSchema, practice: practiceSchema });
const reservation = z.discriminatedUnion('created', [
  z.object({ created: z.literal(true), id: uuid, status: z.literal('processing'), token: uuid }),
  z.object({ created: z.literal(false), id: uuid, status: z.enum(['completed','processing','failed']) }),
]);

function databaseError(error: { code?: string; details?: string }): never {
  if (error.code === '23505') throw new HttpError(409, 'This request key already has a different submission.');
  if (error.code === '23503') throw new HttpError(404, 'Source unavailable.');
  if (error.code === '23514') throw new HttpError(400, 'Choose unresolved criteria from the saved attempt.');
  if (error.code === 'PT429') {
    throw new RateLimitError('Please wait before requesting feedback.', Math.max(1, Number(error.details) || 60));
  }
  throw new HttpError(503, 'Practice storage is unavailable.');
}

// Explicit mode keeps a missing or inaccessible focused row from falling back
// to the full-topic path. No request keys, worker tokens or model metadata leave here.
export async function readPracticeAttempt(
  session: Session, mode: 'full-topic' | 'gap-focused', attemptId: string,
) {
  const id = uuid.parse(attemptId);
  const { client, userId } = session;
  if (mode === 'full-topic') {
    const row = await readAttempt(client, userId, id);
    const e = row.evaluation;
    return {
      attemptId: id, topicId: row.topic_id as string, status: row.status as string,
      practice: { mode, sourceAttemptId: null, selectedCriterionIndexes: [] as number[] },
      evaluation: e ? {
        strengths: e.strengths, gaps: e.gaps, summary: e.feedback_text,
        followUpQuestion: e.follow_up_question ?? null,
        matchScore: e.needs_more_context ? null : e.match_score,
        needsMoreContext: e.needs_more_context,
      } : null,
    };
  }

  if (mode !== 'gap-focused') throw new HttpError(400, 'Unknown practice mode.');
  const { data, error } = await client.from('focused_attempts')
    .select('id,topic_id,status,mode,source_attempt_id,selected_indexes,evaluation')
    .eq('user_id', userId).eq('id', id).maybeSingle();
  if (error) databaseError(error);
  if (!data) throw new HttpError(404, 'Attempt not found.');
  const practice = practiceSchema.parse({
    mode: data.mode, sourceAttemptId: data.source_attempt_id,
    selectedCriterionIndexes: data.selected_indexes,
  });
  if (practice.mode !== 'gap-focused' || !practice.selectedCriterionIndexes.length) {
    throw new HttpError(503, 'The saved practice scope is invalid.');
  }
  return {
    attemptId: id, topicId: data.topic_id as string, status: data.status as string, practice,
    evaluation: data.status === 'completed' ? evaluationSchema.parse(data.evaluation) : null,
  };
}

/** Pass only the session returned by authenticate(request). Full-topic
 * submissions continue to use submitExplanation and the original store. */
export async function submitFocusedPractice(session: Session, raw: unknown) {
  const parsed = envelope.safeParse(raw);
  if (!parsed.success || parsed.data.practice.mode !== 'gap-focused') {
    throw new HttpError(400, 'Invalid focused practice request.');
  }
  const { input, practice } = parsed.data;
  const indexes = [...practice.selectedCriterionIndexes].sort((a, b) => a - b);
  if (!indexes.length || new Set(indexes).size !== indexes.length ||
      input.questId !== undefined || input.priorAttemptId !== null) {
    throw new HttpError(400, 'Select distinct gaps without a quest or revision link.');
  }

  const db = admin();
  const { userId } = session;
  const reserved = await db.rpc('reserve_focused_attempt', {
    p_user_id: userId, p_topic_id: input.topicId, p_request_key: input.requestKey,
    p_source_id: practice.sourceAttemptId, p_indexes: indexes, p_explanation: input.explanation,
  });
  if (reserved.error) databaseError(reserved.error);
  const work = reservation.parse(reserved.data);
  if (!work.created) {
    if (work.status !== 'completed') {
      throw new HttpError(409, work.status === 'failed'
        ? 'This attempt failed. Start a new practice request.'
        : 'This attempt is already being evaluated.');
    }
    return { ...await readPracticeAttempt(session, 'gap-focused', work.id), cached: true };
  }

  const worker = { p_user_id: userId, p_id: work.id, p_token: work.token };
  try {
    const result = await evaluateTargetedPractice(session, {
      input, practice: { ...practice, selectedCriterionIndexes: indexes },
    }, { beforeRetry: () => submissionStore().charge(userId) });
    if (result.outcome !== 'assessed') {
      if (result.outcome === 'invalid-assessment') throw new HttpError(503, 'Invalid assessment.');
      throw new HttpError(result.outcome === 'source-unavailable' ? 404 : 422, result.outcome);
    }
    const completed = await db.rpc('finish_focused_attempt', {
      ...worker, p_evaluation: result.evaluation, p_metadata: result.persistence,
    });
    if (completed.error) databaseError(completed.error);
    return {
      attemptId: work.id, topicId: input.topicId, status: 'completed',
      practice: result.practice, evaluation: result.evaluation, cached: false,
    };
  } catch (error) {
    // If the completion response was lost, the token/status check prevents
    // a late failure from overwriting an already completed score.
    try {
      await db.rpc('finish_focused_attempt', { ...worker, p_evaluation: null, p_metadata: null });
    } catch { /* Preserve the original failure if storage is unreachable. */ }
    if (error instanceof HttpError) throw error;
    throw new HttpError(503, 'Focused evaluation unavailable.');
  }
}
