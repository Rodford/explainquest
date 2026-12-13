# EXQ-101 — Linked revisions and protected history

## Behavior

A revision uses the existing submission flow with a new requestKey and priorAttemptId. It creates a separate attempt and evaluation. The original must belong to the authenticated student and the same topic. Missing, foreign-owner, and different-topic originals are rejected before evaluation or quota consumption. Replaying an identical revision request returns its cached result; changed payloads must use a new key.

The revision captures the current topic title and reference notes. Its AI context includes the prior attempt's saved explanation. Ancestor snapshots, explanations, and feedback remain unchanged. A failed revision can be retried on its own saved attempt without altering its original.

## Database protection

New migration: `supabase/migrations/20261212000000_exq101_protect_revision_history.sql`.

- Blocks updates to saved attempt identity, ownership, topic, explanation, difficulty, prior link, request key/payload, and creation timestamp, including privileged ordinary writes.
- Reuses EXQ-22's existing immutable title/notes snapshot trigger.
- Blocks changes to saved evaluation content, including score, feedback, follow-up question, and rubric metadata. Updating only updated_at is permitted.
- Allows attempt status and worker-token updates required by evaluation/retry.
- Does not block DELETE. Existing foreign keys prevent deleting an original alone while revisions reference it; whole-topic/account deletion remains governed by existing cascades.

No historical rows are rewritten. Future rubric persistence (EXQ-103) must insert metadata with the evaluation. Any intentional historical data correction needs an explicit reviewed migration; ordinary UPDATE will be rejected.

## Verification

The existing PGlite integration harness applies every committed migration plus this working-tree migration to a fresh in-memory PostgreSQL database. Provider responses are mocked; no paid AI requests occur.

Added seven integration cases (including three invalid-link variants) and three production context-adapter unit tests. Checks cover revision chains, changed reference notes, duplicate requests, original preservation after revision failure/retry, privileged content-write rejection, safe deletion, and missing prior-context errors. The integration adapter now loads priorExplanation instead of always returning null; separate adapter tests verify the production implementation.

Results: TypeScript passed; 84 tests passed across seven suites.

From the repository root, using the project's compatible Node runtime:

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vitest/vitest.mjs run tests/submission-integration.test.ts tests/submission-store.test.ts tests/topic-deletion-db.test.ts tests/retry-route.test.ts tests/revision-context.test.ts tests/provider-retry.test.ts tests/evaluator-server.test.ts --reporter=dot
```

This verification used Node 24 through the existing local video-runtime Node executable because the default Node 22.19 runtime is incompatible with current test dependencies.

## Dustin handoff (EXQ-109)

Use the existing POST /api/attempts submission contract with the original topicId, a fresh requestKey, edited explanation, difficulty, and priorAttemptId. Authentication supplies the student identity; never accept user_id from the browser. The existing handler returns 201 for a new completed submission and 200 for a cached replay. Treat an inaccessible original as 404 and request-key conflicts as 409.

Prefill the existing revision editor from the selected original and show its feedback/gaps. Keep the original visible in history after submission. Retrying a failed evaluation uses the retry endpoint and preserves saved input; editing content requires another revision with a new request key.

## Limits and release steps

- Backend/database scope only; no frontend or layout changes.
- PGlite and mocked adapter tests are not a hosted Supabase or browser acceptance run.
- The running local Docker database and hosted database have not received this migration. After review, apply through the normal migration workflow and verify in the target environment before marking deployment complete.
- Null match scores remain EXQ-102; persistent rubric values remain EXQ-103.
- EXQ-98/99 and EXQ-100 local changes are preserved.