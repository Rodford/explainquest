# EXQ-130 · Targeted evaluation

A student can retry two gaps from a four-concept explanation. If one answer is correct and the other is partial, the focused score is **75% on those two gaps**. The other two concepts never enter the calculation. The original attempt stays unchanged.

This server-only function follows the [EXQ-129 draft](EXQ-129-PRACTICE-MODES.md). The practice contract still needs team review. No page or HTTP route calls this function yet.

## How a server caller uses it

The caller obtains a session with `authenticate(request)`. The evaluator uses that session's authenticated Supabase client and user ID. It loads the completed attempt by student, topic and source ID, then reads the matching student's saved evaluation. It uses the original title, notes and difficulty, even if a new input specifies a different difficulty. It never uses a client-supplied list of concepts or model metadata.

The following is an integration example for a future server caller after authentication and successful reservation of the initial evaluation quota. Only the reservation winner should invoke the evaluator. This example omits writes and does not introduce a route.

```ts
import type { authenticate } from '@/lib/supabase.server';
import { submissionStore } from '@/lib/store.server';
import { evaluateTargetedPractice } from '@/lib/targeted-evaluation.server';
import type { ExplanationInput } from '@/lib/validation';

async function evaluateReservedGaps(
  session: Awaited<ReturnType<typeof authenticate>>,
  input: ExplanationInput,
  sourceAttemptId: string,
) {
  const store = submissionStore();
  const result = await evaluateTargetedPractice(session, {
    input,
    practice: {
      mode: 'gap-focused',
      sourceAttemptId,
      selectedCriterionIndexes: [1, 3],
    },
  }, { beforeRetry: () => store.charge(session.userId) });

  if (result.outcome === 'assessed' || result.outcome === 'insufficient-context') {
    return { outcome: result.outcome, practice: result.practice, evaluation: result.evaluation };
  }
  return { outcome: result.outcome };
}
```

Pass the session obtained by the server, never an object deserialized from student input. Keep persistence metadata server-side. The existing full-topic path continues to use the original evaluator. The exported `practiceSchema` recognizes both descriptors. The focused function rejects a full-topic request rather than implicitly changing modes.

## From saved gaps to a score

1. Validate the input and source. Check for inadequate notes before interpreting an empty criteria list. Match the existing 30-word minimum.
2. Read EXQ-103 metadata. Only partial, missing and incorrect criteria qualify. Reject duplicate, unknown, already correct, fractional and negative positions.
3. Sort the selected zero-based positions. Assign compact one-based IDs just for the fixed grader. Construct the rubric locally. There is no rubric generation call.
4. Send the original topic context, the current explanation and only the selected rubric entries. The provider adapter retains its existing retry hook. Require exactly one assessment for each rubric ID and restore the source order.
5. Reuse the existing equal-weight scoring engine. Keep the descriptor separate from the strict public Evaluation. The server result carries assessedScope, original sourceVersions and new persistence metadata for a later handoff.

| Original position | Concept | Grader ID | New assessment | Credit |
| --- | --- | --- | --- | --- |
| 0 | Condition check | — | Outside scope | — |
| 1 | Termination | 1 | Correct | 1 |
| 2 | Initial false condition | — | Outside scope | — |
| 3 | Counter update | 2 | Partial | 0.5 |

The test sends positions [3, 1] and receives IDs [2, 1]. The resulting scope is [1, 3]. The score is 100 × (1 + 0.5) / 2 = 75. A missing or incorrect answer earns zero credit. A valid zero differs from an unassessed result.

## Outcomes

| Outcome | Meaning |
| --- | --- |
| assessed | The selected gaps have an advisory score from 0 through 100. |
| insufficient-context | The saved evaluation requests context or the notes are sparse. The score is null and needsMoreContext is true. |
| source-unavailable | The completed attempt or its feedback could not be read for this student and topic. |
| criteria-unavailable | Stored criteria or version metadata are missing or unusable. |
| no-remaining-gaps | Every criterion on the saved evaluation is correct. |
| invalid-selection | The request shape or selected positions are invalid. |
| invalid-assessment | The returned structured data or criterion IDs failed validation. |

Only assessed and invalid-assessment require a provider response. Database, transport and quota exceptions propagate to the caller. No error produces a fallback grade. Callers remain responsible for failure handling and quota reservation. EXQ-131 will cover request identity, persistence and readback. Do not send focused scores into the existing full-topic storage path.

## Reproduce the checks in PowerShell

```powershell
$env:RUN_LIVE_AI_TESTS = "0"
$env:RUN_EXQ19_BENCHMARK = "0"
$env:RUN_EXQ19_SMOKE = "0"
$env:RUN_FIXED_RUBRIC_SMOKE = "0"
npm.cmd run typecheck
npm.cmd run test:unit -- tests/targeted-evaluation.test.ts --reporter=verbose
npm.cmd run test:unit
```

On December 17, 2026, a temporary Linux checkout of the source and tests at development commit ba22b7e used Node 24, the repository lockfile and Vitest 5.1.2. With five workers, the baseline had 487 passing tests. After the change, TypeScript passed, all 33 new tests passed, and the full Vitest run had 520 passed, 0 failed and 33 skipped. The skipped cases were 23 opt-in AI tests and 10 local Supabase tests.

The new tests use the Supabase query builder with mocked reads and mock the provider transport. They verify application behavior and ID mapping. They do not verify hosted RLS policies, live-model accuracy, semantic quality of free-text feedback or EXQ-19 consistency. No live requests, migrations, UI changes or XP changes are part of this ticket.
