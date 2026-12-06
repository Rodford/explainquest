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
    expect(result.matchScore).toBeNull();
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

    expect(body.instructions).toContain(
  'Give each expected concept equal weight.'
);
    expect(body.store).toBe(false);
    expect(body.text.format.strict).toBe(true);
    expect(passedHooks).toBe(hooks);
  });


it('accepts a null score when context is insufficient', async () => {
  vi.mocked(providerRequest).mockResolvedValue(
    providerResponse({
      ...feedback,
      matchScore: null,
      needsMoreContext: true,
    })
  );

  const result = await evaluate(input, context, hooks);

  expect(result.needsMoreContext).toBe(true);
  expect(result.matchScore).toBeNull();
});



it('preserves empty strengths and gaps without inventing feedback', async () => {
  vi.mocked(providerRequest).mockResolvedValue(
    providerResponse({
      ...feedback,
      strengths: [],
      gaps: [],
    })
  );

  const result = await evaluate(input, context, hooks);

  expect(result.strengths).toEqual([]);
  expect(result.gaps).toEqual([]);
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


describe('EXQ-15 and EXQ-16 evaluation contract', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('includes topic, difficulty, explanation and notes', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      providerResponse(feedback)
    );

    await evaluate(input, context, hooks);

    const [, request] =
      vi.mocked(providerRequest).mock.calls[0]!;

    const body = JSON.parse(request.body as string);
    const submittedInput = JSON.parse(body.input);

    expect(submittedInput.topic).toBe(context.topic);
    expect(submittedInput.referenceNotes).toBe(context.notes);
    expect(submittedInput.explanation).toBe(input.explanation);
    expect(submittedInput.difficulty).toBe(input.difficulty);

    expect(body.instructions).toContain(
      'Accept accurate paraphrases'
    );
  });

  it('rejects missing strengths', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      providerResponse({
        ...feedback,
        strengths: undefined,
      })
    );

    await expect(
      evaluate(input, context, hooks)
    ).rejects.toThrow();
  });

  it('rejects incorrectly typed gaps', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      providerResponse({
        ...feedback,
        gaps: 'Invalid gaps value',
      })
    );

    await expect(
      evaluate(input, context, hooks)
    ).rejects.toThrow();
  });

  it('rejects malformed provider JSON', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      new Response(JSON.stringify({
        status: 'completed',
        output: [{
          content: [{
            type: 'output_text',
            text: 'invalid JSON',
          }],
        }],
      }))
    );

    await expect(
      evaluate(input, context, hooks)
    ).rejects.toThrow();
  });

  it('handles provider failure', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      new Response('Service unavailable', {
        status: 503,
      })
    );

    await expect(
      evaluate(input, context, hooks)
    ).rejects.toThrow(
      'Evaluation provider unavailable'
    );
  });

  it('rejects incomplete provider responses', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      new Response(JSON.stringify({
        status: 'incomplete',
      }))
    );

    await expect(
      evaluate(input, context, hooks)
    ).rejects.toThrow('Incomplete evaluation');
  });

  it.each([0, 100])(
    'accepts a valid boundary score of %s',
    async (score) => {
      vi.mocked(providerRequest).mockResolvedValue(
        providerResponse({
          ...feedback,
          matchScore: score,
        })
      );

      const result = await evaluate(
        input, context, hooks
      );

      expect(result.matchScore).toBe(score);
      expect(result.needsMoreContext).toBe(false);
    }
  );

  it.each([-1, 101, '80', undefined])(
    'rejects an invalid score of %s',
    async (score) => {
      vi.mocked(providerRequest).mockResolvedValue(
        providerResponse({
          ...feedback,
          matchScore: score,
        })
      );

      await expect(
        evaluate(input, context, hooks)
      ).rejects.toThrow();
    }
  );
});


describe('EXQ-16 nullable coverage score', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it.each([0, 50, 100])(
    'rejects numeric score %s when context is insufficient',
    async (score) => {
      vi.mocked(providerRequest).mockResolvedValue(
        providerResponse({
          ...feedback,
          matchScore: score,
          needsMoreContext: true,
        })
      );

      await expect(
        evaluate(input, context, hooks)
      ).rejects.toThrow();
    }
  );

  it('rejects null when context is sufficient', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      providerResponse({
        ...feedback,
        matchScore: null,
        needsMoreContext: false,
      })
    );

    await expect(
      evaluate(input, context, hooks)
    ).rejects.toThrow();
  });

  it('rejects a missing score when context is insufficient', async () => {
    vi.mocked(providerRequest).mockResolvedValue(
      providerResponse({
        ...feedback,
        matchScore: undefined,
        needsMoreContext: true,
      })
    );

    await expect(
      evaluate(input, context, hooks)
    ).rejects.toThrow();
  });
});


