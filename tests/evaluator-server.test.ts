import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('../src/lib/env.server', () => ({
  env: {
    OPENAI_API_KEY: 'test-key',
    OPENAI_MODEL: 'gpt-4o-mini',
  },
}));

vi.mock('../src/lib/provider-retry', () => ({
  providerRequest: vi.fn(),
}));

import { evaluate } from '../src/lib/evaluator.server';
import { providerRequest } from '../src/lib/provider-retry';

const input = {
  topicId: '11111111-1111-4111-8111-111111111111',
  requestKey: '22222222-2222-4222-8222-222222222222',
  explanation: 'A loop repeats instructions.',
  difficulty: 'beginner' as const,
  priorAttemptId: null,
};

const context = {
  topic: 'Programming loops',
  notes: Array(40).fill('reference').join(' '),
  priorExplanation: null,
};

const hooks = {
  beforeRetry: vi.fn(async () => {}),
};

const feedback = {
  concepts: [
    {concept: 'Repetition', status: 'correct', feedback: 'Understands repetition'},
    {concept: 'Termination', status: 'missing', feedback: 'Explain termination conditions'},
  ],
  summary: 'Good basic understanding.', followUpQuestion: 'When does a loop stop?',
  needsMoreContext: false, contextIssue: null,
};
function providerResponse(data: object) {
  return new Response(JSON.stringify({status: 'completed', output: [{content: [{type: 'output_text', text: JSON.stringify(data)}]}]}));
}
beforeEach(() => { vi.resetAllMocks(); });
describe('Production evaluator integration', () => {
  it.each([undefined, null, false, '   ', 'x'.repeat(2001)])('rejects invalid questions (case %#)', async followUpQuestion => {
    vi.mocked(providerRequest).mockResolvedValue(providerResponse({...feedback, followUpQuestion}));
    await expect(evaluate(input, context, hooks)).rejects.toThrow();
  });
  it.each([
    [feedback.concepts, null, 'When does a loop stop?', 'specific gap'],
    [[feedback.concepts[0]], null, 'How would you repeat a menu?', 'new example'],
    [[], 'Two definitions conflict.', 'Which definition should we use?', 'conflicting notes'],
  ] as const)('preserves the question for case %#', async (concepts, contextIssue, question, instruction) => {
    vi.mocked(providerRequest).mockResolvedValue(providerResponse({
      ...feedback, concepts, contextIssue, needsMoreContext: !!contextIssue, followUpQuestion: '  ' + question,
    }));
    const result = await evaluate(input, context, hooks);
    expect(result.followUpQuestion).toBe(question);
    expect(JSON.parse(vi.mocked(providerRequest).mock.calls[0]![1].body as string).instructions).toContain(instruction);
  });
  it.each(['', 'A loop repeats.'])('handles sparse or missing notes without OpenAI: %s', async (notes) => {
    const result = await evaluate(input, {...context, notes}, hooks);
    expect(result.needsMoreContext).toBe(true); expect(result.matchScore).toBeNull();
    expect(providerRequest).not.toHaveBeenCalled();
  });
  it('sends the correct input and preserves retry hooks', async () => {
    vi.mocked(providerRequest).mockResolvedValue(providerResponse(feedback));
    const result = await evaluate(input, context, hooks);
    expect(result.matchScore).toBe(50);
    const [url, request, passedHooks] = vi.mocked(providerRequest).mock.calls[0]!;
    expect(url).toBe('https://api.openai.com/v1/responses');
    const body = JSON.parse(request.body as string);
    expect(JSON.parse(body.input)).toEqual({topic: context.topic, referenceNotes: context.notes, priorExplanation: context.priorExplanation, explanation: input.explanation, difficulty: input.difficulty});
    expect(body.instructions).toContain('Accept accurate paraphrases');
    expect(body.instructions).toContain('Give each expected concept equal weight.');
    expect(body.store).toBe(false); expect(body.temperature).toBe(0); expect(body.text.format.strict).toBe(true);
    expect(body.text.format.schema.properties).toHaveProperty('concepts');
    expect(body.text.format.schema.properties).not.toHaveProperty('matchScore');
    expect(passedHooks).toBe(hooks);
  });
  it('accepts a null score for insufficient context', async () => {
    vi.mocked(providerRequest).mockResolvedValue(providerResponse({...feedback, needsMoreContext: true, contextIssue: 'Notes conflict.', concepts: []}));
    const result = await evaluate(input, context, hooks); expect(result.matchScore).toBeNull(); expect(result.needsMoreContext).toBe(true);
  });
  it.each(['correct', 'incorrect'])('preserves empty feedback arrays for %s concepts', async (status) => {
    vi.mocked(providerRequest).mockResolvedValue(providerResponse({...feedback, concepts: [{...feedback.concepts[0], status}]}));
    const result = await evaluate(input, context, hooks);
    expect(status === 'correct' ? result.gaps : result.strengths).toEqual([]);
    expect(result.matchScore).toBe(status === 'correct' ? 100 : 0);
  });
  it.each([undefined, 'invalid', [], [{concept: 'A', status: 'unknown', feedback: 'A'}], [{concept: 'A', status: 'correct'}]].map(concepts => ({concepts})))('rejects invalid concepts: $concepts', async ({concepts}) => {
    vi.mocked(providerRequest).mockResolvedValue(providerResponse({...feedback, concepts}));
    await expect(evaluate(input, context, hooks)).rejects.toThrow();
  });
  it.each([0, 50, 100, -1, 101, '80', null])('rejects unexpected provider score %s', async (matchScore) => {
    vi.mocked(providerRequest).mockResolvedValue(providerResponse({...feedback, matchScore}));
    await expect(evaluate(input, context, hooks)).rejects.toThrow();
  });
  it('rejects malformed JSON', async () => {
    vi.mocked(providerRequest).mockResolvedValue(new Response(JSON.stringify({status: 'completed', output: [{content: [{type: 'output_text', text: 'invalid JSON'}]}]})));
    await expect(evaluate(input, context, hooks)).rejects.toThrow();
  });
  it('handles provider failure', async () => {
    vi.mocked(providerRequest).mockResolvedValue(new Response('Unavailable', {status:503}));
    await expect(evaluate(input, context, hooks)).rejects.toThrow('Evaluation provider unavailable');
  });
  it('rejects incomplete provider responses', async () => {
    vi.mocked(providerRequest).mockResolvedValue(new Response(JSON.stringify({status:'incomplete'})));
    await expect(evaluate(input, context, hooks)).rejects.toThrow('Incomplete evaluation');
  });
  it('rejects insufficient context with assessed concepts', async () => {
    vi.mocked(providerRequest).mockResolvedValue(providerResponse({...feedback, needsMoreContext: true, contextIssue: 'Notes conflict.'}));
    await expect(evaluate(input, context, hooks)).rejects.toThrow();
  });
  it('rejects insufficient context with no clarification', async () => {
    vi.mocked(providerRequest).mockResolvedValue(providerResponse({...feedback, needsMoreContext: true, concepts: []}));
    await expect(evaluate(input, context, hooks)).rejects.toThrow();
  });
});

it('EXQ-103: production evaluator retains assessed criteria and a prompt fingerprint',async()=>{
 vi.mocked(providerRequest).mockResolvedValue(providerResponse(feedback));
 const output=await evaluate(input,context,hooks);
 expect(output.persistence).toMatchObject({rubricVersion:'equal-weight-concepts-v1',modelIdentifier:'gpt-4o-mini',criterionResults:feedback.concepts});
 expect(output.persistence?.promptVersion).toMatch(/^sha256:[a-f0-9]{64}$/);
});
it('EXQ-103: context guard records that no model assessed the answer',async()=>{
 const output=await evaluate(input,{...context,notes:''},hooks);
 expect(output.persistence).toMatchObject({modelIdentifier:'local-context-guard',criterionResults:[]});
 expect(providerRequest).not.toHaveBeenCalled();
});
