# EXQ-132 · One next step after feedback

## Example for Dustin

A student practiced two concepts at original positions 1 and 4. Their new explanation covers the first concept correctly. They only partly explain how a counter update changes the loop condition. The saved notes contain the phrase “counter update”.

**Try next**

Use one detail from your notes to complete your explanation of “counter update”.

The server returns the following object alongside the existing evaluation.

```json
{
  "kind": "practice-gap",
  "action": "Use one detail from your notes to complete your explanation of “counter update”.",
  "gapIndex": 0,
  "sourceCriterionIndex": 4
}
```

Render guidance.action once as plain text below the corresponding feedback, with the existing practice mode visible. The first gap in the current evaluation is gaps[0]. Its original position is 4 because the focused attempt selected [1, 4] and the student already resolved position 1. Use the exact source attempt and sourceCriterionIndex for a future practice selection. Neither array index is a database ID. Never substitute gapIndex for sourceCriterionIndex.

## Server usage

```ts
import type { authenticate } from '@/lib/supabase.server';
import { readStudyFeedback } from '@/lib/study-guidance.server';

async function feedbackForStudent(
  session: Awaited<ReturnType<typeof authenticate>>,
  mode: 'full-topic' | 'gap-focused',
  attemptId: string,
) {
  return readStudyFeedback(session, mode, attemptId);
}
```

The caller supplies the server session returned by authenticate(request). The helper uses EXQ-131 readback and the original notes snapshot. It checks ownership through the authenticated client before reading focused metadata with the server client. That restricted read requires matching student, topic, focused attempt, source and completed status. The response omits raw metadata, notes and credentials.

For already loaded trusted records, call buildStudyGuidance with practice, evaluation, criterionResults and referenceNotes. Supply the current attempt's ordered results, including correct concepts. A focused attempt uses its own results and the original notes. Neither function makes an AI request, changes scores, saves another evaluation or modifies the existing public Evaluation schema.

## Contract and selection rules

The guidance field is null for unfinished or failed attempts. Otherwise it contains one action of at most 160 characters on one line. Positions are zero-based. The server chooses the first unresolved gap in feedback order to make repeated reads predictable.

| kind | Behavior |
| --- | --- |
| practice-gap | Missing concepts get an explanation prompt. Partial ones get a request for one detail. Incorrect ones get a correction prompt. |
| add-context | Request better notes for an unassessed result, a null score or fewer than 30 reference words. |
| apply-learning | When all assessed concepts are correct and the score is 100, ask for an example. A focused result makes no claim about full-topic mastery. |
| refresh-assessment | If older data has neither trustworthy criterion results nor a usable gap, request a fresh full-topic explanation. |

For practice-gap, gapIndex identifies the displayed gap. If metadata is absent or inconsistent, sourceCriterionIndex is null. For other kinds both positions are null. A short concept phrase can appear in the action only if it occurs in the saved notes. Otherwise the instruction points to the first listed gap. This conservative text match can miss paraphrases. The helper never copies raw feedback or external links into the action.

## Verify locally

```powershell
$env:RUN_LIVE_AI_TESTS = "0"
$env:RUN_EXQ19_BENCHMARK = "0"
$env:RUN_EXQ19_SMOKE = "0"
$env:RUN_FIXED_RUBRIC_SMOKE = "0"
npm.cmd run typecheck
npm.cmd run test:unit -- tests/study-guidance.test.ts --reporter=verbose
npm.cmd run test:unit
```

The new tests exercise the scoring helper with fixture assessments, mock the Supabase transport and verify that feedback generation makes no provider call. This is backend-only work. The helper is available to server callers. No UI or route has been switched over, and the focused read path depends on the EXQ-131 migration. The tests do not measure live model quality.

On December 17, 2026, the temporary Linux workspace based on development ba22b7e plus the Week 4 files through EXQ-132 passed TypeScript and all 21 focused checks. The full Vitest run with five workers reported 557 passed, zero failed and 33 skipped.
