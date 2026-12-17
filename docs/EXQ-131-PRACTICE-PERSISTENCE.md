# EXQ-131 · Saving a focused practice result

**Review draft · December 17, 2026**
Depends on the EXQ-129 practice contract, EXQ-103 criterion metadata and EXQ-130 evaluator.

## What a student should see

A student earns 33% on a full topic. They retry two gaps, earning full credit on one and partial credit on the other. When they reload the result, it should say **75% on 2 selected gaps**. The full-topic score stays at 33%, and the review queue still identifies that topic for review.

## Storage decision

Existing rows in attempts and evaluations are full-topic records, including historical rows without versioned criteria. This migration leaves those records intact. It adds focused_attempts for gap-focused work so the original queue, revision comparison, history and quest reward logic cannot consume a focused score as topic-wide coverage. No new page or HTTP endpoint is enabled.

- The source is a completed full-topic attempt owned by the same student for the same topic. A composite foreign key enforces the relationship and cascades deletion with the source. The evaluator uses the source's immutable difficulty, title and reference snapshot.
- The selected indexes are sorted, zero-based positions within the original ordered criterion_results. The new assessment stores the selected concept snapshots and current model, rubric and prompt versions in server-only metadata. The source retains its own metadata.
- The same student cannot use a request key for both modes. The reservation function and a guard on full-topic insertion use the existing per-student advisory lock. A changed source, topic, selection or explanation conflicts. Reordering valid indexes is equivalent. Duplicate indexes fail validation. The source determines difficulty, so changing a caller-supplied difficulty cannot change the assessment.
- Only the reservation winner consumes initial quota and runs the evaluator. The provider retry hook charges the existing quota. A completed replay returns cached feedback. Pending or failed replays return 409. A deliberate retry of failed focused work requires a fresh request key. Ordinary full-topic retries are unchanged.
- A completion locks the reserved row, checks the student, token, scope, concept order and computed score, and saves feedback and metadata together. Completed and failed records cannot be edited. Browser clients cannot write rows, call the mutation functions, read worker tokens or select other students' rows.
- A focused request cannot include a quest ID or revision link. No focused XP policy is introduced. No historical data is backfilled.

## Server example

Call from trusted server code using the session returned by authenticate(request). The wrapper owns the initial reservation. Do not also reserve a full-topic attempt. Use a fresh UUID per submission and retain it for an identical replay. The example assumes positions 0 and 2 are unresolved.

```ts
import type { authenticate } from '@/lib/supabase.server';
import type { ExplanationInput } from '@/lib/validation';
import { readPracticeAttempt, submitFocusedPractice } from '@/lib/practice-persistence.server';

async function example(
  session: Awaited<ReturnType<typeof authenticate>>,
  input: ExplanationInput,
  sourceAttemptId: string,
) {
  const saved = await submitFocusedPractice(session, {
    input,
    practice: { mode: 'gap-focused', sourceAttemptId, selectedCriterionIndexes: [2, 0] },
  });
  const focused = await readPracticeAttempt(session, 'gap-focused', saved.attemptId);
  const original = await readPracticeAttempt(session, 'full-topic', sourceAttemptId);
  return { focused, original };
}
```

### Readback for Dustin

Pass the attempt ID together with its mode. The result has attemptId, topicId, status, practice and evaluation. The submit response also includes cached. Show the mode and number of selected gaps next to the score. No request key, worker token or model data belongs in a display response.

| Field | Full topic | Focused example |
| --- | --- | --- |
| practice.mode | full-topic | gap-focused |
| practice.sourceAttemptId | null | Original attempt UUID |
| practice.selectedCriterionIndexes | [] | [0, 2] |
| evaluation.matchScore | 33 | 75 |

A missing evaluation means feedback is unavailable. Insufficient historical context reads back with a null score even if an older stored row contains zero. Historical feedback is never rewritten. A missing or inaccessible source returns 404. Invalid selection returns 400. A failed provider response produces no grade. If both completion and failure recording lose connectivity, a reservation can remain processing and needs server-side reconciliation.

## Verification and review

Run these commands in the repository root. The tests create a disposable embedded PostgreSQL database and apply the migrations there. Do not apply the SQL manually to a shared project for this test.

```powershell
$env:RUN_LIVE_AI_TESTS = "0"
$env:RUN_EXQ19_BENCHMARK = "0"
$env:RUN_EXQ19_SMOKE = "0"
$env:RUN_FIXED_RUBRIC_SMOKE = "0"
npm.cmd run typecheck
npm.cmd run test:unit -- tests/practice-persistence.test.ts --reporter=verbose
npm.cmd run test:unit
```

On December 17, a temporary Linux workspace using development ba22b7e plus EXQ-129 and EXQ-130 passed TypeScript and all 16 EXQ-131 tests. The full suite passed 536 tests with 33 opt-in tests skipped and zero failures. Tests use PGlite with real migrations and simulated roles, a local adapter for Supabase requests and mocked AI responses. No hosted rollout, live model evaluation, multi-session race test or browser demonstration is claimed.

| Reviewer | Decision requested | Status |
| --- | --- | --- |
| Rodney | Review migration order, source ownership, cross-mode keys, grants, deletion and recovery policy before rollout. | Pending |
| Dustin | Review the explicit mode and source fields, focused label, empty states and future history integration. | Pending |

Focused attempts currently refer to a full-topic source only. Listing focused history in the application and practicing from a focused result are outside this implementation.
