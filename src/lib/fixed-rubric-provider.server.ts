import 'server-only';
import { z } from 'zod';
import { env } from './env.server';
import { providerRequest } from './provider-retry';
import type { StructuredRequest } from './fixed-rubric-pipeline';

export const requestFixedRubric: StructuredRequest = async (request, hooks) => {
  const response = await providerRequest('https://api.openai.com/v1/responses', {
    method: 'POST', signal: AbortSignal.timeout(45000),
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: env.OPENAI_MODEL,
      ...(env.OPENAI_MODEL === 'gpt-6-luna' ? { reasoning: { effort: 'low' } } : { temperature: 0 }),
      store: false, instructions: request.instructions, input: JSON.stringify(request.input),
      text: { format: { type: 'json_schema', name: request.name, strict: true,
        schema: z.toJSONSchema(request.schema) } },
    }),
  }, hooks);
  if (!response.ok) throw new Error('Evaluation provider unavailable');
  const body = await response.json();
  if (body.status !== 'completed') throw new Error('Incomplete evaluation');
  const text = (body.output ?? []).flatMap((o: {content?: {type: string; text?: string}[]}) => o.content ?? [])
    .filter((c: {type: string}) => c.type === 'output_text')
    .map((c: {text: string}) => c.text).join('');
  return request.schema.parse(JSON.parse(text));
};
