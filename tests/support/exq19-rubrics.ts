import { createHash } from 'node:crypto';
import { z } from 'zod';
import { createFixedRubric, parseFixedRubric, RUBRIC_PROMPT, rubricProviderSchema,
  type FixedRubric } from '../../src/lib/fixed-rubric';
import { rubricKey, type StructuredRequest } from '../../src/lib/fixed-rubric-pipeline';

export const scope = 'exq19-benchmark-v1';
type Source = { topic: string; referenceNotes: string; difficulty: 'beginner' | 'intermediate' };
const fileSchema = z.strictObject({
  model: z.string().min(1),
  entries: z.array(z.strictObject({ topic: z.string(), key: z.string(), rubric: z.unknown() })),
});

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const noRetry = async () => { throw new Error('Benchmark retries disabled'); };

function sources(cases: readonly Source[], model: string) {
  const map = new Map<string, { key: string; input: Source }>();
  for (const { topic, referenceNotes, difficulty } of cases) {
    const key = rubricKey({ scope, topic, notes: referenceNotes, difficulty }, model);
    if (map.has(topic) && map.get(topic)!.key !== key) {
      throw new Error('Inconsistent source or difficulty within a topic');
    }
    map.set(topic, { key, input: { topic, referenceNotes, difficulty } });
  }
  if (map.size !== 5) throw new Error('Expected five source topics');
  return map;
}

// Preparation ends before the first assessment. Only these three source
// fields are sent to the generator, never answers or the review checklist.
export async function prepareRubrics(cases: readonly Source[], model: string, request: StructuredRequest) {
  const entries = [];
  for (const { key, input } of sources(cases, model).values()) {
    const raw = await request({
      name: 'rubric', instructions: RUBRIC_PROMPT, input, schema: rubricProviderSchema,
    }, { beforeRetry: noRetry });
    entries.push({ topic: input.topic, key, rubric: createFixedRubric(raw) });
  }
  return { model, entries };
}

// Check the entire file before the first paid assessment. Bind to its
// reviewed digest and to all five original snapshots, including the model.
export function openRubrics(text: string, sha: string, cases: readonly Source[], model: string) {
  if (digest(text) !== sha) throw new Error('Rubric file does not match the reviewed SHA-256');
  const manifest = fileSchema.parse(JSON.parse(text));
  if (manifest.model !== model) throw new Error('Rubric model mismatch');
  const expected = sources(cases, model);
  const byKey = new Map<string, FixedRubric>();
  for (const { topic, key, rubric } of manifest.entries) {
    if (expected.get(topic)?.key !== key || byKey.has(key)) throw new Error('Duplicate or stale rubric');
    const parsed = parseFixedRubric(rubric);
    if (parsed.needsMoreContext) throw new Error('Unassessed rubric for ' + topic + ': ' + parsed.contextIssue);
    byKey.set(key, parsed);
  }
  if (byKey.size !== expected.size) throw new Error('Incomplete rubric file');
  return { manifest, read: async (key: string) => byKey.get(key) ?? null };
}

// Keep each original score. Missing results cannot count as consistent.
export function consistent(scores: readonly (number | null | undefined)[]) {
  const values = scores.filter((s): s is number => typeof s === 'number' && Number.isFinite(s));
  return scores.length === 3 && values.length === 3 && Math.max(...values) - Math.min(...values) <= 10;
}
