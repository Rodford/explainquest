import 'server-only';
import { z } from 'zod';
import { persistenceSchema } from './evaluation-persistence';
import { HttpError } from './http';
import { readPracticeAttempt } from './practice-persistence.server';
import { admin, type authenticate } from './supabase.server';
import { practiceSchema } from './targeted-evaluation.server';

const action = z.string().trim().min(1).max(160).regex(/^[^\r\n]+$/);
const index = z.number().int().min(0).max(19);

// A single next step lives beside Evaluation so its strict public schema stays intact.
export const studyGuidanceSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('practice-gap'), action,
    gapIndex: index, sourceCriterionIndex: index.nullable(),
  }),
  z.strictObject({
    kind: z.enum(['add-context', 'apply-learning', 'refresh-assessment']),
    action, gapIndex: z.null(), sourceCriterionIndex: z.null(),
  }),
]);
export type StudyGuidance = z.infer<typeof studyGuidanceSchema>;

const feedbackSchema = z.object({
  needsMoreContext: z.boolean(),
  gaps: z.array(z.string()).max(20),
  matchScore: z.number().int().min(0).max(100).nullable(),
});

function general(kind: 'add-context' | 'apply-learning' | 'refresh-assessment', text: string) {
  return studyGuidanceSchema.parse({ kind, action: text, gapIndex: null, sourceCriterionIndex: null });
}

// Only quote a bounded phrase actually present in the saved notes. Never
// interpolate raw provider feedback, URLs, markup, or arbitrary note passages.
function referenceLabel(concept: string, notes: string): string | null {
  const phrase = concept.trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{N}][\p{L}\p{N} +#-]{0,55}$/u.test(phrase)) return null;
  const escaped = phrase.replaceAll('+', '\\+');
  const match = new RegExp('(?<![\\p{L}\\p{N}])' + escaped + '(?![\\p{L}\\p{N}])', 'iu')
    .exec(notes.replace(/\s+/g, ' '));
  return match?.[0] ?? null;
}

export function buildStudyGuidance(args: {
  practice: unknown; evaluation: unknown; criterionResults: unknown; referenceNotes: string;
}): StudyGuidance {
  const practice = practiceSchema.parse(args.practice);
  const feedback = feedbackSchema.parse(args.evaluation);
  const notes = args.referenceNotes;
  if (feedback.needsMoreContext || feedback.matchScore === null ||
      notes.trim().split(/\s+/).filter(Boolean).length < 30) {
    return general('add-context', 'Add more detailed reference notes about this topic before trying again.');
  }

  const parsed = persistenceSchema.shape.criterionResults.safeParse(args.criterionResults);
  const criteria = parsed.success ? parsed.data : [];
  const selected = practice.selectedCriterionIndexes;
  const focused = practice.mode === 'gap-focused';
  // Legacy feedback can have gaps with no criterion metadata. Point to a
  // real displayed gap without guessing a source index or making up a topic.
  const fallback = () => feedback.gaps.length
    ? studyGuidanceSchema.parse({
        kind: 'practice-gap', gapIndex: 0, sourceCriterionIndex: null,
        action: 'Use your notes to explain the first listed gap in your own words.',
      })
    : general('refresh-assessment', 'Submit a new full-topic explanation to identify what to practice.');
  if (!criteria.length || (focused && (selected.length !== criteria.length ||
      selected.some((v, i) => i > 0 && v <= selected[i - 1])))) return fallback();

  // Use current results, never the source's old gap statuses. Gap positions
  // follow buildEvaluation, which omits all correct criteria from gaps.
  const unresolved = criteria.map((item, position) => ({ ...item, position }))
    .filter(item => item.status !== 'correct');
  if (unresolved.length !== feedback.gaps.length ||
      unresolved.some((item, i) => item.feedback.trim() !== feedback.gaps[i].trim())) return fallback();
  if (!unresolved.length) {
    if (feedback.matchScore !== 100) return fallback();
    return general('apply-learning', focused
      ? 'Apply one of the gaps you just resolved to a new example from your notes.'
      : 'Explain this topic with a different example based on your notes.');
  }

  // Keep the order students see in feedback. One response targets one gap.
  const first = unresolved[0];
  const label = referenceLabel(first.concept, notes);
  const target = label ? '“' + label + '”' : 'the first listed gap';
  const text = first.status === 'incorrect'
    ? 'Use your notes to correct your explanation of ' + target + ' in one sentence.'
    : first.status === 'partial'
      ? 'Use one detail from your notes to complete your explanation of ' + target + '.'
      : 'Explain ' + target + ' in your own words using one example based on your notes.';
  return studyGuidanceSchema.parse({
    kind: 'practice-gap', action: text, gapIndex: 0,
    sourceCriterionIndex: focused ? selected[first.position] : first.position,
  });
}

type Session = Awaited<ReturnType<typeof authenticate>>;

/** Use the server session from authenticate(request). No model call or write. */
export async function readStudyFeedback(
  session: Session, mode: 'full-topic' | 'gap-focused', attemptId: string,
) {
  const saved = await readPracticeAttempt(session, mode, attemptId);
  if (saved.status !== 'completed' || !saved.evaluation) return { ...saved, guidance: null };
  const { userId, client } = session;
  const sourceId = saved.practice.sourceAttemptId ?? saved.attemptId;
  const snapshot = await client.from('attempts').select('reference_notes_snapshot')
    .eq('user_id', userId).eq('topic_id', saved.topicId).eq('id', sourceId)
    .eq('status', 'completed').maybeSingle();
  if (snapshot.error) throw new HttpError(503, 'Study notes are unavailable.');
  if (!snapshot.data) throw new HttpError(404, 'Source unavailable.');

  let criterionResults: unknown;
  if (mode === 'gap-focused') {
    // EXQ-131 keeps metadata server-only. Check the RLS read above first and
    // scope this narrow privileged lookup to the same owner, topic and source.
    const result = await admin().from('focused_attempts').select('metadata')
      .eq('user_id', userId).eq('topic_id', saved.topicId).eq('id', saved.attemptId)
      .eq('source_attempt_id', sourceId).eq('status', 'completed').maybeSingle();
    if (result.error) throw new HttpError(503, 'Practice details are unavailable.');
    if (!result.data) throw new HttpError(404, 'Attempt not found.');
    criterionResults = result.data.metadata?.criterionResults;
  } else {
    const result = await client.from('evaluations').select('criterion_results')
      .eq('user_id', userId).eq('attempt_id', saved.attemptId).maybeSingle();
    if (result.error) throw new HttpError(503, 'Evaluation details are unavailable.');
    if (!result.data) throw new HttpError(404, 'Evaluation not found.');
    criterionResults = result.data.criterion_results;
  }

  const guidance = buildStudyGuidance({
    practice: saved.practice, evaluation: saved.evaluation, criterionResults,
    referenceNotes: snapshot.data.reference_notes_snapshot ?? '',
  });
  return { ...saved, guidance };
}
