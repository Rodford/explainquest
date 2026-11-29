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
  strengths: ['Understands repetition'],
  gaps: ['Explain termination conditions'],
  summary: 'Good basic understanding.',
  followUpQuestion: 'When does a loop stop?',
  matchScore: 80,
  needsMoreContext: false,
};

function providerResponse(data: object) {
  return new Response(JSON.stringify({
    status: 'completed',
    output: [{
      content: [{
        type: 'output_text',
        text: JSON.stringify(data),
      }],
    }],
  }));
}

describe('EXQ-83 and EXQ-84 backend integration', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('handles missing notes without calling OpenAI', async () => {
    const result = await evaluate(
      input,
      { ...context, notes: '' },
      hooks
    );

    expect(result.needsMoreContext).toBe(true);
    expect(result.matchScore).toBe(0);
    expect(providerRequest).not.toHaveBeenCalled();
  });

  it('handles sparse notes without calling OpenAI', async () => {
    const result = await evaluate(
      input,
      { ...context, notes: 'A loop repeats.' },
      hooks
    );

    expect(result.needsMoreContext).toBe(true);
    expect(providerRequest).not.toHaveBeenCalled();
  });

  it('uses the detailed rubric and preserves retry hooks', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      providerResponse(feedback)
    );

    const result = await evaluate(input, context, hooks);

    expect(result.matchScore).toBe(80);

    const [, request, passedHooks] =
      vi.mocked(providerRequest).mock.calls[0]!;

    const body = JSON.parse(request.body as string);

    expect(body.instructions).toContain('Conceptual accuracy: 40 points');
    expect(body.store).toBe(false);
    expect(body.text.format.strict).toBe(true);
    expect(passedHooks).toBe(hooks);
  });

  it('normalizes conflicting context to an unassessed score', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      providerResponse({
        ...feedback,
        matchScore: 90,
        needsMoreContext: true,
      })
    );

    const result = await evaluate(input, context, hooks);

    expect(result.needsMoreContext).toBe(true);
    expect(result.matchScore).toBe(0);
  });

  it('provides nonempty strengths and gaps', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      providerResponse({
        ...feedback,
        strengths: [],
        gaps: [],
      })
    );

    const result = await evaluate(input, context, hooks);

    expect(result.strengths.length).toBeGreaterThan(0);
    expect(result.gaps.length).toBeGreaterThan(0);
  });

  it('rejects invalid evaluation scores', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      providerResponse({
        ...feedback,
        matchScore: 101,
      })
    );

    await expect(
      evaluate(input, context, hooks)
    ).rejects.toThrow();
  });
});
