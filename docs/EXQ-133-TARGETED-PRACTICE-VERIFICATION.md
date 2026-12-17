# EXQ-133 · Targeted practice verification

December 17, 2026 · ExplainQuest Week 4 · Aric Sydow

**Result.** All 14 scenarios passed. On a four-concept explanation worth 38%, the student can score 100% on the single gap they fix. Reloading the original attempt still shows 38%. A successful focused attempt only describes the selected concepts.

## Reproduce the run

Use the repository root with dependencies installed, the EXQ-130 through EXQ-132 modules and the EXQ-131 migration present. The new test reads migration files into a disposable PGlite database. It requires no hosted migration or API key.

```powershell
$env:RUN_LIVE_AI_TESTS = "0"
$env:RUN_EXQ19_BENCHMARK = "0"
$env:RUN_EXQ19_SMOKE = "0"
$env:RUN_FIXED_RUBRIC_SMOKE = "0"
npm.cmd run typecheck
npm.cmd run test:unit -- tests/targeted-practice-flow.test.ts --reporter=verbose
npm.cmd run test:unit -- --maxWorkers=5
```

Verification used a Linux test copy of development at `ba22b7e` with the proposed Week 4 files through EXQ-133, Node v24.24.0 and Vitest v5.1.2. The commands used `npm` on Linux. The Windows equivalents appear above.

| Check | Observed |
| --- | --- |
| TypeScript | Passed with no type errors |
| EXQ-133 | 14 passed, 0 failed, 0 skipped |
| Full suite including EXQ-133 | 571 passed, 0 failed, 33 skipped across 63 files |
| Skipped cases | 23 opt-in live AI tests and 10 local Supabase tests |

No failing EXQ-133 scenario was excluded. The skipped tests are outside this fixture suite.

## Fixed examples

See [the fixture data](../tests/fixtures/practice/targeted-cases.ts) and [the combined test](../tests/targeted-practice-flow.test.ts). The source notes cover the condition, loop termination, a condition that starts false and the counter update. At zero-based positions 0 through 3, the original classifications are correct, missing, incorrect and partial. Giving one point for correct and half for partial yields 1.5 out of 4, rounded to 38%.

The first four tests select only position 1, loop termination. Each uses a fixed response, submits the student's answer, then reads the saved result through a fresh client. Each checks the source ID and selection, the stored feedback, the next action and the unchanged full-topic result.

| Student answer | Fixed classification | Focused score after reload | Next action |
| --- | --- | --- | --- |
| The loop exits when the condition is false. | Correct | 100% | Apply the idea in another example |
| The condition decides when the loop stops. | Partial | 50% | Complete the explanation of loop termination |
| The counter increases by one. | Missing | 0% | Explain loop termination |
| The loop exits whenever the condition is true. | Incorrect | 0% | Correct the explanation of loop termination |

## Scope, errors and readback

| Scenario | Observed behavior |
| --- | --- |
| 5. Change unselected concepts | Original scores differ at 38% and 75%. The focused request content, 50% score and advice match. Each result retains its own source. |
| 6. Two gaps and replay | Selection [3, 1] reloads as [1, 3]. The rubric uses the saved notes after a later edit. Reversed response IDs still give 75%. Replaying the request in sorted order uses one record and one provider call. Changing the selection under the same key returns 409. |
| 7–10. Empty, duplicate, out-of-range and already correct | Each of [], [1, 1], [4] and [0, 1] yields `invalid-selection` and submission status 400. No focused attempt or provider call occurs. |
| 11. All concepts correct | The evaluator returns `no-remaining-gaps`. Full-topic feedback suggests applying the idea. Empty submission returns 400 without a write or provider call. |
| 12. Insufficient notes | The evaluator reports insufficient context. The original score stays null and the advice asks for more notes. The write path returns 404 without a focused record or provider call. |
| 13. Another student | Reading the saved focused feedback and submitting against the owner's source both return 404. |
| 14. Extra provider ID | Submission returns 503. The one saved attempt has failed status, no evaluation and no guidance. |

**Demo for the team.** In scenario 6, the student fixes loop termination and partly explains the counter update. The score is (1 + 0.5) / 2 = 75%. Only the counter update remains in the new gap list. The advice points to current gap 0 and original criterion 3. Using 0 as the original position would send the student back to the condition they already explained correctly.

## Limits and integration notes

Read the source feedback before offering focused practice. A generic 404 from the write path cannot explain that a source needs more notes. Use the existing `add-context` guidance for that case.

The suite uses the actual scoring, persistence and study guidance functions. A local adapter translates the Supabase client's requests to SQL under simulated roles. This checks the migration and stored data locally. It does not exercise hosted Supabase, real sign-in, HTTP routes or the browser interface.

Fixed provider responses make the results repeatable. No paid calls were made. This run cannot establish how consistently a live model grades student answers. A live benchmark such as EXQ-19 requires separate approval of a spending limit.
