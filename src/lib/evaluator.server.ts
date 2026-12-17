import { conceptPersistence } from './evaluation-persistence';
import 'server-only';
import { z } from 'zod';
import { env } from './env.server';
import { evaluationSchema } from './validation';
import { conceptAssessmentProviderSchema, buildEvaluation } from './concept-scoring';
import type { Evaluator } from './submission';
import { providerRequest } from './provider-retry';
import { EVALUATION_PROMPT } from './evaluation-prompt';
import { createFixedRubricPipeline, type RubricRepository } from './fixed-rubric-pipeline';
import { requestFixedRubric } from './fixed-rubric-provider.server';

// A server caller can bind a reviewed, read-only set of rubrics. No request
// body can select a rubric or enable this path. Never generate one on a miss.
export function createPinnedEvaluator(scope: string, read: RubricRepository['get']): Evaluator {
  const pipeline = createFixedRubricPipeline({
    async get(key) {
      const rubric = await read(key);
      if (rubric == null) throw new Error('Missing pinned rubric');
      return rubric;
    },
    async putIfAbsent() { throw new Error('Pinned rubrics are read-only'); },
  }, requestFixedRubric, env.OPENAI_MODEL);
  return async (input, context, hooks) => {
    if (context.priorExplanation !== null || input.priorAttemptId != null) {
      throw new Error('Pinned evaluation requires a standalone explanation');
    }
    if (sparse(context.notes)) return evaluate(input, context, hooks);
    const { evaluation } = await pipeline({
      scope, topic: context.topic, notes: context.notes,
      difficulty: input.difficulty, explanation: input.explanation,
    }, {
      beforeRetry: hooks.beforeRetry,
      async beforeAdditionalCall() { throw new Error('Unexpected extra provider call'); },
    });
    return evaluation;
  };
}

function sparse(notes: string) {
  return notes.trim().split(/\s+/).filter(Boolean).length < 30;
}

export const evaluate: Evaluator = async (input, context, hooks) => {
  // Detect missing or sparse reference notes.
  if (sparse(context.notes)) {
    const evaluation = evaluationSchema.parse({
      strengths: [
        'An explanation was submitted for evaluation.',
      ],
      gaps: [
        'There are not enough reference notes to assess understanding.',
      ],
      matchScore: null,
      summary:
        'More reference notes are needed before an accurate evaluation can be completed. The score has not been assessed.',
      followUpQuestion:
        'Can you provide more detailed reference notes about this topic?',
      needsMoreContext: true,
    });
    return {...evaluation, persistence:{rubricVersion:'sparse-context-guard-v1',promptVersion:'sparse-context-guard-v1',modelIdentifier:'local-context-guard',criterionResults:[]}};
  }

  // Only expressly selected disposable topics can use the offline walkthrough.
  if (process.env.NODE_ENV === 'development' &&
      env.NEXT_PUBLIC_SUPABASE_URL === 'http://127.0.0.1:54321' &&
      process.env.EXQ_LOCAL_DEMO_TOPIC_IDS?.split(',').includes(input.topicId)) {
    const { evaluateLocalDemo } = await import('./local-demo.server');
    return evaluateLocalDemo(context.topic, input.explanation);
  }

  // Structured OpenAI evaluation.
  // Preserve provider retry and usage hooks.
  const response = await providerRequest(
    'https://api.openai.com/v1/responses',
    {
      method: 'POST',
      signal: AbortSignal.timeout(45000),

      headers: {
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },

      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        ...(env.OPENAI_MODEL === "gpt-6-luna"
          ? { reasoning: { effort: "low" } }
          : { temperature: 0 }),
        store: false,

        instructions: EVALUATION_PROMPT,

        input: JSON.stringify({
          topic: context.topic,
          referenceNotes: context.notes,
          priorExplanation: context.priorExplanation,
          explanation: input.explanation,
          difficulty: input.difficulty,
        }),

        text: {
          format: {
            type: 'json_schema',
            name: 'evaluation',
            strict: true,
            schema: z.toJSONSchema(
              conceptAssessmentProviderSchema
            ),
          },
        },
      }),
    },
    hooks
  );

  if (!response.ok) {
    throw new Error('Evaluation provider unavailable');
  }

  const body = await response.json();

  if (body.status !== 'completed') {
    throw new Error('Incomplete evaluation');
  }

  const text = (body.output ?? [])
    .flatMap(
      (o: {
        content?: { type: string; text?: string }[];
      }) => o.content ?? []
    )
    .filter(
      (c: { type: string }) =>
        c.type === 'output_text'
    )
    .map(
      (c: { text: string }) => c.text
    )
    .join('');

  // Reject invalid responses instead of silently
  // changing scores or inventing feedback.
  const raw = JSON.parse(text);
  return {...buildEvaluation(raw), persistence:conceptPersistence(raw,env.OPENAI_MODEL)};
};
