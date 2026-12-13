import { z } from 'zod';
import { createHash } from 'node:crypto';
import { EVALUATION_PROMPT } from './evaluation-prompt';
import { conceptAssessmentProviderSchema } from './concept-scoring';

export const persistenceSchema = z.strictObject({
  rubricVersion: z.string().trim().min(1).max(200),
  promptVersion: z.string().trim().min(1).max(200),
  modelIdentifier: z.string().trim().min(1).max(200),
  criterionResults: z.array(z.strictObject({
    concept: z.string().min(1).max(500),
    status: z.enum(['correct','partial','missing','incorrect']),
    feedback: z.string().min(1).max(2000),
  })).max(20),
});
export type EvaluationPersistence = z.infer<typeof persistenceSchema>;
export const CONCEPT_RUBRIC_VERSION = 'equal-weight-concepts-v1';
export const CONCEPT_PROMPT_VERSION = 'sha256:' + createHash('sha256').update(EVALUATION_PROMPT).digest('hex');
export function conceptPersistence(raw: unknown, model: string): EvaluationPersistence {
  const assessment = conceptAssessmentProviderSchema.parse(raw);
  return persistenceSchema.parse({rubricVersion:CONCEPT_RUBRIC_VERSION,
    promptVersion:CONCEPT_PROMPT_VERSION,modelIdentifier:model,criterionResults:assessment.concepts});
}
