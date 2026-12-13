# EXQ-100 — Evaluation recovery verification and API handoff

## Work added

Extended tests/submission-integration.test.ts with six focused cases:
- Timeout, malformed/out-of-range evaluation response, and provider service failure each
  save a failed attempt without feedback or changes to the original explanation/notes.
- Each failure case is then retried successfully using the same attempt ID and original
  notes even after the topic's current reference notes are edited.
- Repeated successful retry returns the cached result without another evaluation.
- Both minute and daily retry-quota rejection leave the saved row, worker token, usage
  count and unused retry key unchanged.
- Another student cannot retry the attempt; owner state and usage remain unchanged and
  no evaluator call occurs.

Existing regression tests also cover overlapping retry clicks, stale worker protection,
atomic result persistence, immutable completed results, per-student request keys, quota
rollover, provider backoff, and authenticated route validation.

## Dustin's EXQ-108 integration contract

The existing endpoint is POST /api/attempts/{id}/retry.
Authorization: Bearer <student access token>.
Content-Type: application/json.
Body: { "retryKey": "<new UUID for a deliberate retry action>" }.

Do not send user IDs, changed explanation text, notes or scores. The route derives the
student from authenticate(request). retryEvaluation(userId, attemptId, retryKey, store,
evaluator) reconstructs input from the saved attempt and uses its original snapshots.

- 200: { attemptId, evaluation, cached }. cached=true means no evaluator was dispatched.
- 400: malformed ID/body or unexpected fields.
- 401: missing or rejected authentication.
- 404: missing or inaccessible attempt; no provider call.
- 409: active evaluation, retry-key conflict, or a previously used failed retry key.
- 429: server quota denied; response includes retryAfterSeconds and Retry-After.
- 503: evaluation unavailable; the explanation was already saved before evaluation.

Preserve the same retry key when replaying the same action after a transport problem.
Use a fresh key for a new deliberate retry after another failure. A concurrent request
must not launch another evaluation. The UI should refresh saved status on 409 rather
than assume success or automatically create repeated retries.

Retry is not editing: changing explanation text or its evaluation context belongs to a
new submission/revision. Display the saved explanation while retry is pending or failed.
Never turn null matchScore into zero; nullable storage itself belongs to EXQ-102.

## Existing limits and dispatch behavior

The committed evaluation_limits defaults are 5 dispatches per rolling minute and 50 per
UTC calendar day, per student. They are database configuration, not UI constants.
Reservations and automatic redispatches consume quota; cached results do not. Rejected
reservations roll back their attempted changes. Usage accounting is conservative: a
reservation can count even if evaluation later fails before an external request.

Provider retries allow at most three total requests for eligible 503 or explicit
rate_limit_exceeded responses. Backoff honors Retry-After within the bounded wait.
Network timeouts are not automatically replayed because the provider outcome is unknown.
Billing-quota exhaustion and invalid credentials are not automatic-retry candidates.

## Reproduce and results

With installed dependencies and compatible Node (verified using Node 24):

```powershell
npm run typecheck
npx --no-install vitest run tests/submission-integration.test.ts tests/provider-retry.test.ts tests/submission-store.test.ts tests/retry-route.test.ts tests/evaluator-server.test.ts --reporter=verbose
```

Observed results: TypeScript passed; 5 test files passed; 64 tests passed; no test failures.
The six added cases are included in those 64, not additional to that count.

Database tests use the existing isolated PGlite harness and apply committed migrations.
They execute real SQL functions, while evaluator/provider calls are mocked. Overlapping
JavaScript request tests exercise reservation/replay behavior but are not a multi-connection
hosted PostgreSQL load test. No hosted database, Docker data or paid AI service is touched.

## Limits of this verification

A database outage can prevent fail_evaluation from recording the failed status. Existing
runEvaluation returns a safe 503 and does not automatically redispatch; a saved attempt
may remain processing if its worker disappears or failure persistence is unavailable.
Automatic stale-worker recovery is not implemented or claimed by this task.

Successful insufficient-context persistence still depends on EXQ-102: committed
match_score storage remains NOT NULL. This task tests recovery using valid numeric
results and malformed response rejection, not completion of nullable-score integration.