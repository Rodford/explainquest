# EXQ-31 — Review Queue Query Engine and Staleness Filter

Implemented and verified November 25, 2026 on explainquest-dev. Both ticket criteria passed: correct topic selection and database query execution under 100 ms on the indexed test dataset. Frontend integration remains for the team. No GitHub changes were made.

## Delivered

- Applied migration 20261125205936_review_queue_exq31.sql: caller-scoped review_queue view, get_review_queue RPC, and completed-attempt index.
- ReviewQueueItem TypeScript response contract.
- GET /api/review-queue adapter with authentication and private, no-store responses.
- Repeatable SQL checks, local PostgreSQL test runner, hosted evidence and four route tests.

## Rules agreed for this standalone implementation

| Situation | Behavior |
| --- | --- |
| Latest completed, evaluated attempt scores below 70 | Include |
| Latest score is exactly 70 or higher | Include only if stale |
| No saved attempt in at least five elapsed days | Include |
| Never attempted | Count five days from topic creation |
| Newer successful revision improves score | Use the revision score |
| Newer pending or failed attempt | Counts as recent activity; does not erase the previous completed score |
| Old attempt receives delayed feedback | Order by attempt creation time, not evaluation arrival |
| Low score and stale | One entry with both reason flags |
| needs_more_context is true | Preserve the flag; literal score threshold still applies. UI should label the context issue rather than imply a reliable mastery judgment |

Low-score entries come first, then oldest activity, then topic ID for stable ordering. Timestamps use elapsed time, not local calendar dates. Default result limit is 100; RPC p_limit clamps to 1–500. Pagination beyond 500 is not included in this ticket.

## Team connection

Use a signed-in student's Supabase client:

```ts
const { data, error } = await supabase.rpc('get_review_queue', { p_limit: 100 });
```

Alternatively, the provided Next.js route accepts GET /api/review-queue with Authorization: Bearer <student access token>. It returns an array matching src/lib/review-queue.ts. The route uses the default 100-record limit. Empty arrays mean no review items. Authentication failures return 401; database failures return a generic 500.

The view and function run with the caller's permissions and existing row-level policies. Anonymous callers are denied. Never use a service-role client for this student-facing query.

Display topic_title, latest_score when present, and badges for has_low_score and is_stale. Use topic_id to open the team's topic/explanation screen. The team can import the response type without importing server configuration.

The supplied Next.js adapter uses the existing foundation's environment validation, which requires its private service configuration. Those real private values and Vercel setup are still pending under EXQ-82. The SQL/RPC is already deployed and can be called directly by the team's authenticated Supabase client. No real browser journey or staged UI integration is claimed.

## Verification

The same SQL suite passed locally and on hosted Supabase across 13 scenarios, the exact five-day and 69/70 boundaries, two student identities, anonymous denial, ordering, result limits and rollback cleanup.

Hosted benchmark: two students, 2,000 topics, 20,000 attempts and 20,000 evaluations; 1,000 topics per student; 100-result page. Planning plus execution times:

| Run | Milliseconds |
| --- | ---: |
| 1 | 46.694 |
| 2 | 44.273 |
| 3 | 44.111 |
| 4 | 43.922 |
| 5 | 43.695 |

These are database timings on freshly inserted, cached test data with no competing load, not network response times or a production service guarantee. Raw EXPLAIN evidence is in EXQ-31-hosted-results.json. Every fixture was rolled back; independent inspection confirmed all six original tables remained empty. Supabase security advisors returned no findings.

TypeScript checking passed. All 49 application tests passed, including the four new review-route checks with mocked authentication/database services. Database ownership checks ran against actual PostgreSQL roles separately.

## Reproduce

This ZIP is a focused integration package, not a complete running application. It includes the core migration as a prerequisite and the review migration. On the existing explainquest-dev project both are already applied; do not run them again.

- Install test dependencies with npm ci.
- Run npm run test:review to exercise an isolated embedded PostgreSQL database.
- Run npx vitest run tests/review-queue.test.ts for the adapter checks.
- supabase/test-review-queue.sql can be executed in a development project's SQL editor after both migrations. It temporarily creates synthetic students and benchmark records, then rolls them back. Do not use it as production load testing.

Other package.json scripts belong to the full foundation workspace and may require files outside this focused package. Integrate the adapter and supporting files into the team's application instead of replacing their package.json.

## Jira evidence

Attach ExplainQuest-EXQ-31-Review-Queue.zip and this report. Suggested comment:

Implemented review_queue view and get_review_queue function on explainquest-dev. Latest score below 70 or at least five days without an attempt correctly identifies review topics. Verified 13 scenarios, student isolation, limits and ordering. Five hosted database runs measured 43.695–46.694 ms on 2,000 topics / 20,000 attempts / 20,000 evaluations. All fixtures rolled back. Frontend connection awaits team code; no GitHub push.
