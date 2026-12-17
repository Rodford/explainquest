# EXQ-19 score consistency

December 17, 2026. In progress. The default application evaluator is unchanged.
The optional fixed-rubric path is a candidate for comparison. It uses the existing
provider adapter and concept scoring. It has no production caller or database writes.

## What failed

The [December 6 report](ai-benchmark/2026-12-06T01-17-46-531Z/scored-results.json)
recorded 132 of 135 expected labels (97.78%, preliminary review), 17 flags
for separate feedback review and only 11 of 15 consistent cases on gpt-6-luna.

| Case | Three scores | Spread | What to inspect in the feedback |
| --- | --- | --- | --- |
| loops-partial | 50, 33, 33 | 17 | Timing of the condition check and the infinite loop risk |
| arrays-correct | 75, 100, 100 | 25 | Whether organizing related values is an extra requirement |
| functions-partial | 25, 38, 13 | 25 | Overlap between reusing code and avoiding duplication |
| conditionals-partial | 33, 50, 50 | 17 | Whether the two branches are assessed separately |

The archived public responses lack criterion IDs, so these are possible causes.
The [first prototype run](ai-rubric-smoke/2026-12-06T01-29-26-853Z/results.json)
gave functions-partial 33 and 17 with the same three criteria. Keeping criteria
fixed still allows judgments to vary. Two later smoke sessions scored it 38/38
and 50/50 with separately generated four-item rubrics.

## Offline verification

Run from the repository root in PowerShell.

```powershell
$env:RUN_LIVE_AI_TESTS = "0"
$env:RUN_EXQ19_BENCHMARK = "0"
$env:RUN_EXQ19_SMOKE = "0"
$env:RUN_FIXED_RUBRIC_SMOKE = "0"
npm.cmd run typecheck
npm.cmd run test:unit -- tests/exq19-consistency.test.ts --reporter=verbose
npm.cmd run test:unit
```

The regression test replays the archived scorer in a temporary directory.
A passing test means it caught the four failures. Synthetic provider responses
exercise five preparations and 45 independent assessments. A separate test
varies the verdicts and verifies that 33, 67, 33 fails. No label, weight,
fixture or threshold changes are required. Offline tests cannot establish
accuracy or consistency on the live model.

## Optional paid verification

Agree on a budget and the evaluator to be accepted before starting. Check the
[fixture checklist](../tests/fixtures/ai/README.md) with a reviewer before running.
Use the same configured model and source revision for both stages. Run only
with the project's synthetic examples and local server environment. Never commit keys.
Request counts do not guarantee a dollar limit.

1. Preparation sends only topic, difficulty and reference notes. This stage
   makes up to five provider requests with retries disabled. Run in PowerShell
   only after approval.

   ```powershell
   $env:EXQ19_MODE = "prepare"
   $env:RUN_EXQ19_BENCHMARK = "1"
   try { npm.cmd run test:unit -- tests/evaluation-benchmark.live.test.ts --reporter=verbose }
   finally { $env:RUN_EXQ19_BENCHMARK = "0" }
   ```

2. Stop and review the five rubrics against the notes alone. Check for missing,
   overlapping or invented requirements. Record reviewer, model, file and the
   printed SHA-256. Keep the bytes unchanged, including line endings. Do not
   tune criteria to the answers or select a favorable run. A checksum checks
   file identity. It cannot establish that a review took place.
3. After review and budget confirmation, replace both placeholders below.
   This stage makes up to 45 assessment requests with retries disabled.
   It checks the entire rubric file before grading. Each original answer is
   evaluated independently three times using the same rubric for its topic.

   ```powershell
   $env:EXQ19_RUBRIC_FILE = "docs/ai-rubrics/<timestamp>.json"
   $env:EXQ19_RUBRIC_SHA256 = "<reviewed lowercase SHA-256>"
   $env:EXQ19_MODE = "fixed"
   $env:RUN_EXQ19_BENCHMARK = "1"
   try { npm.cmd run test:unit -- tests/evaluation-benchmark.live.test.ts --reporter=verbose }
   finally {
     $env:RUN_EXQ19_BENCHMARK = "0"
     Remove-Item Env:EXQ19_MODE, Env:EXQ19_RUBRIC_FILE, Env:EXQ19_RUBRIC_SHA256
   }
   ```

4. Preserve every result, including errors. Inspect the new timestamped
   raw-results.json for model, prompt hashes, rubric set and criterion statuses.
   Fill in reviewedBy and all 45 review.json entries by meaning against the
   original expected labels. Record unsupported feedback separately. Run
   `node scripts/score-ai-benchmark.mjs docs/ai-benchmark/<new-timestamp>`.
   Keep the raw, reviewed and scored files together. The capture step alone
   cannot verify detection.

Both checks must pass. Detection must be at least 80% across all expected labels.
Every case must have three valid scores with a spread of at most 10 points.
An unassessed answer stays unscored and fails this sufficient-context benchmark.
The standard mode still exercises the application evaluator and retains its
normal retry policy. A passing candidate report alone cannot certify the default
evaluator. Keep EXQ-19 open until the required evaluator has passing reviewed evidence.
