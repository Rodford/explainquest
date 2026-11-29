> Historical snapshot: see [Backend sprint 03](BACKEND-SPRINT-03-HANDOFF.md) for the current hosted rollout and UI status.

# Backend sprint 02 — evaluation retries and usage limits

Prepared November 28, 2026. Local implementation for EXQ-90 and EXQ-91, with regression protection for EXQ-81. Keep these tickets In Progress until the coordinated database/application update, frontend recovery controls and staging checks are complete.

## Delivered

- POST /api/attempts/{id}/retry accepts a strict JSON body containing retryKey (UUID).
- The server authenticates the student, verifies ownership in the database and reuses the saved attempt and original topic/note snapshots.
- A failed attempt can be claimed by exactly one retry worker. Duplicate retry keys never start another worker. A completed attempt returns its saved feedback.
- A new per-evaluation token fences completion and failure writes: late writes from an earlier worker cannot modify a newer retry.
- Per-user database-backed limits cover original submissions, revisions, explicit retries, and additional automatic provider dispatches.
- HTTP 429 includes Retry-After and retryAfterSeconds for the application's cooldown display.
- Bounded exponential backoff handles selected explicit provider errors; total evaluation time remains bounded by the shared 45-second abort signal.

## Development defaults

The SDD does not prescribe exact numeric limits. Current defaults are 5 evaluation starts per rolling 60 seconds and 50 per UTC calendar day. These are provisional settings stored in evaluation_limits, not browser-controlled inputs.

Every accepted initial evaluation or retry consumes a unit before provider dispatch. Each automatic provider redispatch consumes another. Failed evaluations consume quota conservatively; cached responses, duplicate requests and denied claims do not. A reservation that rolls back does not consume a unit.

Usage records reference the user, not the topic, so deleting a topic cannot reset that user's daily allowance. Separate users have separate limits. Account deletion cascades the user's usage records. Production retention of expired usage rows should be configured before long-term operation.

When a new submission is blocked at reservation, no attempt is created. The interface must retain the unsent text. When a retry is blocked, the saved attempt remains failed and its retry key is not consumed. When an automatic redispatch is blocked, the saved attempt becomes failed and the response is 429.

## Retry behavior

Send Authorization: Bearer <student access token>, Content-Type: application/json and:

```json
{ "retryKey": "<UUID for this deliberate retry action>" }
```

Preserve that retry key across duplicate clicks or network replay. If a retry itself finishes unsuccessfully, a later deliberate retry uses a new retry key. The original submission requestKey does not change.

Responses:

| Status | Meaning |
| --- | --- |
| 200 | Newly recovered feedback or cached completed feedback; inspect cached |
| 400 | Invalid body or attempt ID |
| 401 | Missing/invalid session |
| 404 | Missing or inaccessible saved attempt |
| 409 | Evaluation active, retry already consumed, or key reused for another attempt |
| 429 | Local minute/daily cap; display supplied cooldown |
| 503 | Explanation remains saved, but evaluation could not be completed |

Retries cannot change the explanation, topic, difficulty or revision link. Use the revision endpoint for edits.

Automatic provider retry is limited to explicit 503 responses and 429 responses identifying rate_limit_exceeded. There are at most three provider requests per evaluation run. Delays begin at 500 ms and 1,000 ms plus up to 249 ms jitter. Retry-After can increase the delay; waits over four seconds return the unavailable response rather than retrying earlier than requested.

Insufficient billing quota, authentication errors, invalid input, ambiguous network errors/timeouts, refusals and malformed successful outputs are not automatically replayed. The provider's error categories were checked against [OpenAI's error documentation](https://developers.openai.com/api/docs/guides/error-codes).

This is not an exactly-once billing guarantee across an external service. An explicit retry after an ambiguous failure may incur another charge. Automatic and explicit retries are intentionally counted against the local allowance.

## Database and rollout

The candidate change is supabase/drafts/evaluation_retry_limits.sql. It is tested locally but **not applied to the hosted Supabase project** and is not yet in migration history.

It adds:

- attempts.evaluation_token.
- evaluation_limits, evaluation_usage and evaluation_retries, with indexes, row-level security and no browser privileges.
- consume_evaluation_quota, reserve_evaluation_retry and fail_evaluation functions, callable only by the server role.
- Updated reservation logic and a token-aware complete_attempt signature.

Before deploying:

1. Review numeric limits and the UTC reset convention with the team.
2. Generate a migration through the team's Supabase workflow and place the reviewed candidate SQL in it.
3. Coordinate application and database changes in a quiet development/staging window. The old three-argument complete_attempt signature is replaced; the updated server requires the fourth token argument.
4. Do not serve the updated handlers against the old hosted schema.
5. Test authenticated REST calls and parallel requests on staging before marking the tickets Done.

Processing attempts are deliberately not reclaimed just because a timer expires. If a process dies before it records failure, the attempt remains processing. An operator must establish the worker is no longer running before recovery. A durable worker/lease-reconciliation system is a future integration decision, not a hidden automatic resend.

## Verification

All 97 automated tests and TypeScript checking passed locally. The tests cover:

- Twenty overlapping retry clicks: one worker, one saved attempt, one successful evaluation.
- Duplicate and cross-attempt retry keys; foreign-user denial.
- Stale completion/failure tokens after a new retry takes ownership.
- Ten parallel new submissions with a five-request limit: exactly five admitted.
- Daily caps, expired rolling windows, previous UTC-day usage, user isolation and free cached responses.
- Quota failure during automatic backoff and preservation of failed attempt state.
- Server-only database permissions.
- Backoff growth, maximum retries, provider cooldowns, non-retryable errors, network ambiguity and timeout cancellation.
- Actual retry handler validation, session errors, 429 bodies/headers, and production-store RPC argument/error mapping.
- Existing validation, submission idempotency, linked revisions, history and comparison regressions.

Database concurrency tests use embedded PostgreSQL with overlapping application calls on one connection. They verify database predicates and constraints locally; hosted multi-session contention testing for this new migration is still pending.

The production build passed with synthetic credentials. The client audit checked 29 browser artifacts and found neither server-key names nor supplied secret values. It also detected an intentionally inserted synthetic secret and removed the test artifact. The Windows restricted runner initially could not write build files; verification passed when run with the necessary local permissions.

No live OpenAI calls, hosted database changes, deployment or GitHub push occurred. Build artifacts use test credentials; rebuild with approved development settings before serving the app.

## Integration files and next steps

This ZIP is an incremental source handoff to overlay on the complete local ExplainQuest foundation. It includes the previous slice's history/revision routes for context. It is not a standalone runnable app.

Next: connect the results/history/revision and retry UI, show quota cooldown states, and verify the full workflow on staging. EXQ-94 remains To Do until the quest schema and reward-preservation behavior can be integrated and tested.

