import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinnedEvaluator } from '../src/lib/evaluator.server';
import { requestFixedRubric } from '../src/lib/fixed-rubric-provider.server';
import { persistenceSchema } from '../src/lib/evaluation-persistence';
import { benchmarkCases } from './fixtures/ai/benchmark-cases';
import { consistent, digest, noRetry, openRubrics, prepareRubrics, scope } from './support/exq19-rubrics';

vi.mock('server-only', () => ({}));
vi.mock('../src/lib/env.server', () => ({ env: { OPENAI_MODEL: 'offline', OPENAI_API_KEY: 'unused' } }));

// Synthetic verdicts test the pipeline only. Never send any request off the machine.
const model = 'offline';
const hooks = { beforeRetry: noRetry };
const requests: { name: string; input: Record<string, unknown> }[] = [];
const reply = (value: unknown) => Response.json({
  status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
});
function assessment(correct: number) {
  return {
    assessments: [3, 1, 2].map(id => ({
      id, status: id <= correct ? 'correct' : 'missing', feedback: 'Evidence for item ' + id,
    })),
    summary: 'Synthetic response.', followUpQuestion: 'Can you give an example?',
  };
}
const transport = vi.fn(async (_url: string, init: RequestInit) => {
  const body = JSON.parse(String(init.body));
  const input = JSON.parse(body.input);
  const name = body.text.format.name;
  requests.push({ name, input });
  expect(body.store).toBe(false);
  if (name === 'rubric') return reply({
    needsMoreContext: false, contextIssue: null, clarificationQuestion: null,
    concepts: input.referenceNotes.split('. ').slice(0, 3),
  });
  expect(name).toBe('fixed_assessment');
  return reply(assessment(1));
});
beforeEach(() => {
  requests.length = 0;
  vi.stubGlobal('fetch', transport);
});
afterEach(() => { vi.unstubAllGlobals(); });

const prepare = () => prepareRubrics(benchmarkCases, model, requestFixedRubric);
const open = (text: string) => openRubrics(text, digest(text), benchmarkCases, model);
function sample(c = benchmarkCases[0]) {
  return {
    input: { topicId: randomUUID(), requestKey: randomUUID(), difficulty: c.difficulty,
      explanation: c.explanation, priorAttemptId: null },
    context: { topic: c.topic, notes: c.referenceNotes, priorExplanation: null },
  };
}

it('replays the December 6 report in a temporary directory and still fails all four spreads', () => {
  const dir = mkdtempSync(join(tmpdir(), 'exq19-'));
  try {
    const archive = 'docs/ai-benchmark/2026-12-06T01-17-46-531Z';
    for (const name of ['raw-results.json', 'review.json']) {
      copyFileSync(join(archive, name), join(dir, name));
    }
    const result = spawnSync(process.execPath, ['scripts/score-ai-benchmark.mjs', dir], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    const report = JSON.parse(readFileSync(join(dir, 'scored-results.json'), 'utf8'));
    expect(report).toMatchObject({ matched: 132, expected: 135, passed: false });
    expect(report.rows).toHaveLength(45);
    const failed = report.consistency.filter((row: {pass: boolean}) => !row.pass);
    expect(failed).toMatchObject([
      {caseId: 'loops-partial', spread: 17}, {caseId: 'arrays-correct', spread: 25},
      {caseId: 'functions-partial', spread: 25}, {caseId: 'conditionals-partial', spread: 17},
    ]);
    for (const row of report.consistency) expect(consistent(row.scores)).toBe(row.pass);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it('prepares five answer-blind rubrics and reuses them for all 45 independent assessments', async () => {
  const set = await prepare();
  const text = JSON.stringify(set);
  expect(requests).toHaveLength(5);
  for (const {name, input} of requests) {
    const c = benchmarkCases.find(c => c.topic === input.topic)!;
    expect(name).toBe('rubric');
    expect(input).toEqual({topic: c.topic, referenceNotes: c.referenceNotes, difficulty: c.difficulty});
  }
  for (let run = 0; run < 3; run++) {
    const grade = createPinnedEvaluator(scope, open(text).read);
    for (const c of benchmarkCases) {
      const {input, context} = sample(c);
      const entry = set.entries.find(e => e.topic === c.topic)!;
      const result = await grade(input, context, hooks);
      expect(requests.at(-1)).toEqual({name: 'fixed_assessment', input: {
        topic: c.topic, referenceNotes: c.referenceNotes, difficulty: c.difficulty,
        rubric: entry.rubric.concepts, explanation: c.explanation,
      }});
      expect(result.matchScore).toBe(33);
      const saved = persistenceSchema.parse(result.persistence);
      expect(saved.rubricVersion).toBe('fixed-rubric-v1:' + entry.key);
      expect(saved.criterionResults.map(r => r.status)).toEqual(['correct', 'missing', 'missing']);
    }
  }
  expect(transport).toHaveBeenCalledTimes(50);
});

it('keeps variable grades visible even under the same rubric', async () => {
  const grade = createPinnedEvaluator(scope, open(JSON.stringify(await prepare())).read);
  const scores = [];
  for (const n of [1, 2, 1]) {
    const {input, context} = sample();
    transport.mockResolvedValueOnce(reply(assessment(n)));
    scores.push((await grade(input, context, hooks)).matchScore);
  }
  expect(scores).toEqual([33, 67, 33]);
  expect(consistent(scores)).toBe(false);
});

it('accepts exactly ten points and rejects eleven, incomplete or unassessed runs', () => {
  expect(consistent([10, 20, 17])).toBe(true);
  for (const scores of [[1, 12, 7], [0, null, 0], [1, 1], [1, 1, 1, 1], [0, undefined, 0]]) {
    expect(consistent(scores)).toBe(false);
  }
});

it('rejects file edits, model changes and stale note snapshots before grading', async () => {
  const text = JSON.stringify(await prepare());
  expect(() => openRubrics(text + ' ', digest(text), benchmarkCases, model)).toThrow(/SHA-256/);
  expect(() => openRubrics(text, digest(text), benchmarkCases, 'other')).toThrow(/model/);
  const changed = benchmarkCases.map(c => ({...c, referenceNotes: c.referenceNotes + '!'}));
  expect(() => openRubrics(text, digest(text), changed, model)).toThrow(/stale/);
  expect(transport).toHaveBeenCalledTimes(5);
});

it('rejects incomplete, duplicate, malformed and insufficient rubrics even with a new digest', async () => {
  const {entries} = await prepare();
  const check = (list: unknown[]) => open(JSON.stringify({model, entries: list}));
  expect(() => check(entries.slice(1))).toThrow(/Incomplete/);
  expect(() => check([...entries, entries[0]])).toThrow(/Duplicate/);
  entries[0].rubric.concepts[0].id = 9;
  expect(() => check(entries)).toThrow(/concept/);
  entries[0].rubric = {needsMoreContext: true, concepts: [], contextIssue: 'Notes unclear',
    clarificationQuestion: 'Could you expand the notes?'};
  expect(() => check(entries)).toThrow(/Unassessed/);
  expect(transport).toHaveBeenCalledTimes(5);
});

it('never generates replacements, grades revisions or charges for sparse notes', async () => {
  const {input, context} = sample();
  const grade = createPinnedEvaluator(scope, async () => null);
  await expect(grade(input, context, hooks)).rejects.toThrow(/Missing pinned/);
  await expect(grade(input, {...context, priorExplanation: 'First attempt'}, hooks)).rejects.toThrow(/standalone/);
  await expect(grade(input, {...context, notes: 'Too short'}, hooks))
    .resolves.toMatchObject({needsMoreContext: true, matchScore: null});
  expect(transport).not.toHaveBeenCalled();
});

it('rejects invented assessment IDs instead of computing a score', async () => {
  const grade = createPinnedEvaluator(scope, open(JSON.stringify(await prepare())).read);
  const invalid = assessment(1);
  invalid.assessments[0].id = 9;
  transport.mockResolvedValueOnce(reply(invalid));
  const {input, context} = sample();
  await expect(grade(input, context, hooks)).rejects.toThrow(/Assessment IDs/);
  expect(transport).toHaveBeenCalledTimes(6);
});

it('stops a retryable response before a second provider call', async () => {
  transport.mockResolvedValueOnce(new Response(null, {status: 503}));
  await expect(prepare()).rejects.toThrow(/retries disabled/);
  expect(transport).toHaveBeenCalledTimes(1);
});
