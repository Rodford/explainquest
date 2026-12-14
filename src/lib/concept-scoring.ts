import { z } from 'zod';
import { evaluationSchema, followUpQuestionSchema, type Evaluation } from './validation';

// Internal provider contract; the public Evaluation type is unchanged.
export const conceptAssessmentProviderSchema = z.strictObject({
  needsMoreContext: z.boolean(),
  contextIssue: z.string().min(1).max(2000).nullable(),
  concepts: z.array(z.strictObject({
    concept: z.string().min(1).max(500),
    status: z.enum(['correct', 'partial', 'missing', 'incorrect']),
    feedback: z.string().min(1).max(2000),
  })).max(20),
  summary: z.string().min(1).max(4000),
  followUpQuestion: followUpQuestionSchema,
});

export function buildEvaluation(raw: unknown): Evaluation {
  const assessment = conceptAssessmentProviderSchema.parse(raw);
  const { needsMoreContext, contextIssue, concepts, summary, followUpQuestion } = assessment;
  if (needsMoreContext) {
    if (concepts.length !== 0 || !contextIssue?.trim()) {
      throw new Error('Invalid insufficient-context assessment');
    }
    return evaluationSchema.parse({
      strengths: [], gaps: [contextIssue.trim()], summary, followUpQuestion,
      matchScore: null, needsMoreContext: true,
    });
  }
  if (contextIssue !== null || concepts.length === 0) {
    throw new Error('Invalid sufficient-context assessment');
  }
  const seen = new Set<string>();
  const strengths: string[] = [];
  const gaps: string[] = [];
  let earnedHalfPoints = 0;
  for (const item of concepts) {
    const key = item.concept.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!key || !item.feedback.trim() || seen.has(key)) {
      throw new Error('Blank or duplicate concept assessment');
    }
    seen.add(key);
    if (item.status === 'correct') {
      earnedHalfPoints += 2;
      strengths.push(item.feedback.trim());
    } else {
      if (item.status === 'partial') earnedHalfPoints += 1;
      gaps.push(item.feedback.trim());
    }
  }
  return evaluationSchema.parse({
    strengths, gaps, summary, followUpQuestion,
    matchScore: Math.round(earnedHalfPoints * 100 / (concepts.length * 2)),
    needsMoreContext: false,
  });
}
