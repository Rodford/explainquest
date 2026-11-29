> Historical snapshot: see [Backend sprint 03](BACKEND-SPRINT-03-HANDOFF.md) for the current hosted rollout and UI status.

# Backend sprint — saved feedback, history, comparison, and revisions

Prepared November 28, 2026. Local source changes only; no GitHub push, deployment, live AI request, or database migration was performed for this slice.

## Scope and ticket status

This begins the work assigned to Robert Dresner using the existing foundation. It does not mark all of his Jira tickets complete.

| Ticket | Progress in this slice | Remaining |
| --- | --- | --- |
| EXQ-89: Evaluation results presentation | Saved evaluation retrieval available, including strengths, gaps, summary, follow-up, score and rubric data | Results UI and integration |
| EXQ-90: Evaluation retry | Existing duplicate guard preserved | Explicit retry ownership, bounded backoff, timeout/recovery tests |
| EXQ-91: Usage limits | No changes | Atomic per-user rate and daily limits, agreed thresholds |
| EXQ-92: Linked revisions | Dedicated revision endpoint plus database-backed preservation/replay tests | Editor integration and staged student walkthrough |
| EXQ-93: History and comparison | Paginated history, own-attempt retrieval, same-topic comparison and changed-text response | Timeline/comparison components and browser verification |
| EXQ-94: Topic deletion safeguards | Existing core cascades unchanged | Quest schema integration and completed-reward preservation checks |

Do not mark these UI/integration tickets finished solely from this package.

## API contract

All endpoints require the existing Authorization: Bearer <student token> authentication. Responses use private, no-store. Ownership filters are applied explicitly using the verified user ID, in addition to the existing database row-level policies. These read paths use the student-scoped client, not service-role access.

### GET /api/attempts/history

Optional query parameters: topicId (UUID), limit (1–50, default 20), offset (0–10000, default 0). Unknown or duplicate parameters return 400.

Returns { items, nextOffset }. Items include id, topic_id, topic_title_snapshot, difficulty, prior_attempt_id, status and created_at. Ordering is newest first, then ID descending to break timestamp ties. A null nextOffset means the final page. Unknown/inaccessible topic filters return an empty page.

This is offset pagination. New attempts arriving between page requests can shift rows; refresh the first page after submitting a new attempt. The offset cap intentionally bounds requests; cursor pagination can replace it for larger histories.

### GET /api/attempts/{id}

Returns the saved attempt and an evaluation object, or evaluation:null if no feedback exists. The evaluation contains strengths, gaps, feedback_text, follow_up_question, match_score, needs_more_context, criterion_results, rubric_version and creation time.

Missing and foreign attempts return the same 404 response. Failed/pending attempts remain readable. Internal request payloads and provider identifiers are not selected.

### GET /api/attempts/{originalId}/compare?with={revisedId}

Both records must belong to the signed-in student and the same topic. The caller chooses which record is original and which is revised; the endpoint does not require a direct parent/child link, allowing comparison across a topic's history.

Returns original, revised, diff, scoreDelta and scoresComparable. diff contains prefix, removed, added and suffix. Reconstruct either full text from these segments. This uses a bounded, linear-time contiguous-span comparison; several separate edits may be grouped into one highlighted span. It is not a minimal word-level diff.

Render all text as escaped text nodes, never raw HTML. Display removed text on the original side and added text on the revised side; include labels in addition to color.

scoreDelta is null unless both attempts completed, both have feedback, neither requires more context, and rubric versions match. It is a percentage-point difference, not an inferred concept count. Never manufacture “3/4 concepts” from a 75 score: use actual criterion_results when the final evaluator provides them.

### POST /api/attempts/{originalId}/revision

JSON body:

```json
{
  "requestKey": "<new UUID for this intentional revision>",
  "explanation": "A loop stops once its condition becomes false.",
  "difficulty": "beginner"
}
```

The server reads the accessible original and supplies its topic and ID. Client-supplied topicId, priorAttemptId, user IDs and other unknown fields are rejected. The existing submission coordinator and database reservation enforce duplicate protection.

Responses: 201 new evaluation; 200 cached replay; 409 duplicate pending/failed request or changed-payload key reuse; 503 saved explanation with unavailable evaluation. Keep the same requestKey when retrying the same HTTP submission. A failed evaluation must use the future explicit evaluation-retry workflow; do not generate a new submission key automatically.

Revisions create a separate linked attempt. They never overwrite the original explanation or its saved feedback.

## Verification

November 28: TypeScript checking and all 73 automated tests passed.

Fourteen new handler/comparison tests cover owner filtering, absent/foreign records, paging, validation, authentication, pending feedback, compatible and incompatible scores, cross-topic rejection, revision input tampering, cached/conflict responses, generic errors, and exact text reconstruction including Unicode.

These handler tests use simulated authenticated query clients. A separate embedded PostgreSQL integration test runs the actual migrations and submission coordinator to verify linked revision persistence, unchanged original text and feedback, and cached revision replay.

Live browser login, hosted REST reads, full frontend integration, and live model calls have not been exercised in this slice. Existing environment configuration requirements remain.

## Package use

The ZIP contains only new/changed files for review. Overlay them onto the existing complete ExplainQuest source; it is not a standalone app and does not contain credentials or installed dependencies.

Run npm run check from the complete project. The new route handlers depend on the existing auth, validation, submission, and evaluator modules.

Next implementation priority: EXQ-90 and EXQ-91 together, so explicit retries have concurrency protection and consume agreed usage limits without bypassing EXQ-81.

