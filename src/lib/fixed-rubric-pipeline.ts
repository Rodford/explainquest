import type { EvaluationPersistence } from './evaluation-persistence';
import { createHash } from 'node:crypto';
import type { z } from 'zod';
import {
  RUBRIC_PROMPT, FIXED_ASSESSMENT_PROMPT, rubricProviderSchema,
  fixedAssessmentProviderSchema, createFixedRubric, parseFixedRubric,
  buildUnassessedRubricEvaluation, buildFixedEvaluation, type FixedRubric,
} from './fixed-rubric';

export interface RubricRepository {
  get(key: string): Promise<unknown | null>;
  // Atomic insert-if-absent; return the canonical stored rubric, including on conflict.
  putIfAbsent(key: string, rubric: FixedRubric): Promise<unknown>;
}
export type RubricInput = {
  scope: string; topic: string; notes: string; difficulty: 'beginner' | 'intermediate';
  explanation: string;
};
export type StructuredRequest = (request: {
  name: string; instructions: string; input: unknown; schema: z.ZodType;
}, hooks: { beforeRetry: () => Promise<void> }) => Promise<unknown>;
export type UsageHooks = { beforeRetry: () => Promise<void>; beforeAdditionalCall: () => Promise<void> };

export function rubricKey(input: Omit<RubricInput, 'explanation'>, model: string) {
  return createHash('sha256').update(JSON.stringify([
    'fixed-rubric-v1', model, RUBRIC_PROMPT, input.scope, input.topic, input.notes, input.difficulty,
  ])).digest('hex');
}

export function createFixedRubricPipeline(repository: RubricRepository, request: StructuredRequest, model: string) {
  return async (input: RubricInput, hooks: UsageHooks) => {
    const key = rubricKey(input, model);
    const existing = await repository.get(key);
    let rubric: FixedRubric;
    let generated = false;
    if (existing !== null) {
      rubric = parseFixedRubric(existing);
    } else {
      const raw = await request({
        name: 'rubric', instructions: RUBRIC_PROMPT, schema: rubricProviderSchema,
        input: { topic: input.topic, referenceNotes: input.notes, difficulty: input.difficulty },
      }, hooks);
      // No student answer or expected benchmark labels are sent to the generator.
      rubric = parseFixedRubric(await repository.putIfAbsent(key, createFixedRubric(raw)));
      generated = true;
    }
    const persistence = (criterionResults: EvaluationPersistence['criterionResults']): EvaluationPersistence => ({
      rubricVersion: 'fixed-rubric-v1:' + key,
      promptVersion: 'sha256:' + createHash('sha256').update(RUBRIC_PROMPT + '\n' + FIXED_ASSESSMENT_PROMPT).digest('hex'),
      modelIdentifier: model, criterionResults,
    });
    if (rubric.needsMoreContext) {
      return { key, rubric, generated, evaluation: {...buildUnassessedRubricEvaluation(rubric),persistence:persistence([])} };
    }
    // The initial submission reservation covers the first provider call.
    // Charge the second call separately if this attempt generated a rubric.
    if (generated) await hooks.beforeAdditionalCall();
    const raw = await request({
      name: 'fixed_assessment', instructions: FIXED_ASSESSMENT_PROMPT,
      schema: fixedAssessmentProviderSchema,
      input: { topic: input.topic, referenceNotes: input.notes, difficulty: input.difficulty,
        rubric: rubric.concepts, explanation: input.explanation },
    }, hooks);
    const evaluation=buildFixedEvaluation(rubric, raw);
    const assessment=fixedAssessmentProviderSchema.parse(raw);
    const criteria=rubric.concepts.map(concept=>{
      const item=assessment.assessments.find(item=>item.id===concept.id)!;
      return {concept:concept.concept,status:item.status,feedback:item.feedback};
    });
    return { key, rubric, generated, evaluation:{...evaluation,persistence:persistence(criteria)} };
  };
}
