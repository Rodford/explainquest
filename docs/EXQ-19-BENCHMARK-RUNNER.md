# EXQ-19 benchmark runner

This is a two-phase live benchmark for the production evaluator. The existing
`tests/fixtures/ai/benchmark-cases.ts` and fixture README define the five topics,
15 cases, and expected labels based on SDD section 4.4. Review and freeze those
labels before running; do not adjust them to improve measured results.

## Capture real outputs (uses OpenAI API credits)

From the repository root in PowerShell:

```powershell
npm.cmd run typecheck
$env:RUN_EXQ19_BENCHMARK = '1'
npx.cmd vitest run tests/evaluation-benchmark.live.test.ts --reporter=verbose
Remove-Item Env:RUN_EXQ19_BENCHMARK
```

No development server or browser is required. The test loads `.env.local` if
present and calls `evaluate` in `src/lib/evaluator.server.ts` with synthetic
fixtures. It does not create attempts in Supabase. The retry hook is intentionally
empty because the benchmark is not a user submission. Provider retries may result
in more than 45 HTTP requests. The regular unit suite skips this benchmark by default.

The production evaluator's actual model and source hashes are recorded, rather
than setting a different model or temperature for the benchmark. The current
production request does not set temperature explicitly. The capture records each
response or failure to `docs/ai-benchmark/<timestamp>/raw-results.json` as it goes,
then creates `review.json`. The capture fails if a case has an invalid response
or unexpectedly insufficient context. All 15 fixtures are intended to be assessed.

## Review and score (no additional API calls)

For each observation, compare the actual feedback to that case's fixed expected
strength and gap labels. Match by meaning, not exact wording. Credit a label only
if the corresponding feedback identifies that concept accurately and in the
correct category. For a gap, the response must identify the missing or incorrect
concept and not assert the misconception as true. One feedback item may cover
multiple distinct labels if it genuinely identifies them. Never infer a label
from the score alone. List unsupported, invented, or contradictory feedback
separately, including fabricated strengths and unjustified gaps. A relevant,
accurate extra detail is not necessarily invented. For expected-empty arrays,
review the actual array and flag any unsupported entries.

Edit `review.json`: set `reviewedBy` to the reviewer and replace each null review
field with an array. `matchedStrengths` and `matchedGaps` must use exact strings
from the fixture's expected label arrays (the feedback itself need not match the
wording). `unsupportedFeedback` contains strings describing each unsupported
item and why; use `[]` only after review. If an output is invalid or missing,
record empty matched arrays and explain the failure; the scorer will still fail.

Example PowerShell command (select the actual results directory):

```powershell
$report = Get-ChildItem docs/ai-benchmark -Directory | Sort-Object Name -Descending | Select-Object -First 1
node scripts/score-ai-benchmark.mjs $report.FullName
```

The scoring command emits per-case matched/expected counts, per-run detection
rates, overall detection, all per-case score spreads, unsupported feedback, and
`scored-results.json`. It exits nonzero on incomplete reviews or captures,
invalid responses, unexpected insufficient context, a detection rate below 80%,
or a score spread greater than 10. The 80% threshold is applied to all expected
labels across all three runs; per-run rates are additionally reported.
Unsupported feedback is listed separately for review as required by Jira.

No scores are imputed for unassessed cases. Do not report a pass until real
responses have been reviewed and the scorer succeeds. Retain failed captures
as defect evidence; rerun all 15 cases three times after a prompt/model change.
