# EXQ-81 — Duplicate submission protection

Implemented November 25, 2026. Database migration applied to explainquest-dev. Local server integration and verification are ready for team review. No GitHub push or Vercel deployment.

## Behavior

The server validates the explanation and authenticates the student, then reserves (user_id, request_key) before invoking the evaluator. PostgreSQL serializes reservations for that user/key; the existing unique constraint remains the final database safeguard. Separate users may use the same UUID independently.

| Request | Response | Additional AI call |
| --- | --- | --- |
| First valid submission | 201 with attempt and evaluation after completion | One |
| Same normalized payload while processing | 409 | None |
| Same payload after completion | 200 with cached:true and saved evaluation | None |
| Same key with changed payload | 409 | None |
| Provider failure on first submission | 503; attempt stays saved and failed | No automatic retry |
| Replay of a failed/interrupted submission | 409 | None |

The new reserve_attempt and complete_attempt functions are SECURITY INVOKER and executable only by service_role. The authenticated browser cannot invoke them directly. The HTTP server derives the user ID from its verified session, never from the submitted body. Completion inserts feedback and changes status in one transaction. A repeated completion does not overwrite saved feedback.

The store now reads the actual evaluation columns created in EXQ-27; it no longer expects a nonexistent result column. Successful submission responses are private and not cached by intermediaries.

## Frontend contract

POST /api/attempts requires Authorization: Bearer <student access token>, Content-Type: application/json, and:

```json
{
  "topicId": "<topic UUID>",
  "requestKey": "<UUID generated once for this submission>",
  "explanation": "A loop repeats while its condition is true.",
  "difficulty": "beginner",
  "priorAttemptId": null
}
```

Keep the SAME key for double-clicks and network retries. Do not generate a new key each time fetch runs. Preserve the pending payload and key across recovery where appropriate. An intentionally new explanation or revision gets a new key. A revision also supplies priorAttemptId from the same user's topic.

Normalization occurs before reservation: surrounding explanation whitespace is trimmed, missing priorAttemptId becomes null, and unexpected fields are rejected. Payload comparison is JSONB structural comparison, so property order does not matter.

On 409, show the saved attempt/history rather than silently resubmitting with a new key. A revised payload cannot overwrite an existing key. The client should still disable Submit while waiting, but database protection does not depend on that button state.

## Verification

- TypeScript checking passed; all 58 automated tests passed.
- Integration tests use actual embedded PostgreSQL migrations and the real submission coordinator. Twenty overlapping submissions resulted in one attempt and one stub evaluator invocation. The completed replay used saved feedback.
- The actual HTTP handler was exercised with database-backed storage and mocked authentication/evaluator: 201, cached 200, changed-payload 409, and no-store response headers.
- Additional checks cover failed providers, lost workers, foreign topics/prior attempts, independent user keys, atomic completion and browser-role permission denial.
- Five parallel hosted Supabase reservation calls returned one created:true winner and four created:false results, all for the same attempt ID.
- Hosted repeated completion produced one attempt and one evaluation. Replay returned the completed reservation.
- All temporary hosted fixtures were deleted. Independent counts confirmed the six core tables were empty afterward. Security advisors returned no findings.

Raw hosted evidence: EXQ-81-VERIFICATION.json. Automated cases: tests/submission-integration.test.ts. The embedded database executes SQL through one connection; hosted calls separately verify reservations across parallel requests. No live OpenAI API call was made or charged. Provider-call counting uses a controlled evaluator stub.

## Limits and team handoff

This guarantees at-most-once automatic evaluator dispatch per retained user/key through this submission path. It cannot guarantee that an external provider completed a call if a process died after sending it. Such an attempt stays reserved; it is deliberately not auto-replayed. Explicit recovery/retry ownership is EXQ-90 and must preserve this guard when the team implements it.

Real service/OpenAI credentials and deployment remain under EXQ-82. Team UI and staging integration remain pending. EXQ-83 should replace the foundation evaluator/prompt and provide final rubric metadata. Currently completion labels its metadata foundation-v1 and stores an empty criterion-results array; it does not invent per-concept evidence or award XP.

The two prerequisite migrations and EXQ-81 migration are included. All are already applied to explainquest-dev: do not replay manually there. New environments should apply migrations in filename order.

This is a focused source handoff, not a complete app. After npm ci, run npx vitest run tests/submission-integration.test.ts. Other package scripts belong to the full foundation workspace. Integrate relevant source files into the team's app; do not replace its dependency setup wholesale.

## Suggested Jira comment

Implemented server-side reservation and atomic completion backed by the existing unique (user_id, request_key) constraint. Duplicate in-progress/failed submissions return 409; completed duplicates return cached feedback; changed-payload key reuse returns 409. Automated integration verified one stored attempt and one stub evaluator call across 20 overlapping submissions. Hosted parallel reservation and completion checks passed. All 58 tests and type checking pass. Ready for review; frontend/staging integration and live provider configuration remain separate.
