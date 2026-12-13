# EXQ-103 — Persistent rubric and evaluation version information

## Evaluation evidence

The current concept evaluator now supplies internal persistence metadata: actual criterion concepts/statuses/feedback, rubric version, SHA-256 fingerprint of the prompt, and configured model identifier. The local sparse-context guard identifies itself as local-context-guard rather than falsely claiming an AI evaluation occurred.

Submission validates this metadata separately, passes it into the atomic completion RPC, and returns the unchanged public Evaluation shape. The database stores criteria, rubric_version, prompt_version and model_identifier together with feedback before marking the attempt completed. Attempt-detail readback now includes prompt/model versions. Existing EXQ-101 triggers protect saved metadata from updates.

Older callers without metadata continue to work but are explicitly marked legacy-unversioned, with empty criteria. They are not mislabeled as a current rubric. Historical rows remain unchanged.

## Persistent reusable rubrics

Migration `20261213065613_exq103_rubric_persistence.sql` adds evaluation_rubrics keyed by owner, topic, and the existing 64-character rubric hash. A composite foreign key enforces topic ownership and cascades topic deletion. RLS is enabled; browser and anonymous roles have no table/RPC access. The server role can select/insert/delete, but cannot update saved rubrics.

`rubricRepository(userId, topicId)` implements Aric's existing RubricRepository interface. get scopes every query by owner/topic/key and validates saved data. putIfAbsent validates input, uses an atomic insert-if-absent RPC, and returns the canonical saved winner. Errors propagate rather than pretending persistence succeeded.

The existing fixed-rubric pipeline now also returns persistence metadata on its evaluation, including the rubric hash and a fingerprint of the generator/grader prompts. Its existing usage hooks and rubric key inputs are unchanged.

## Aric handoff

Use the new repository with createFixedRubricPipeline, binding userId from verified server authentication and topicId from an owned attempt. Preserve the existing owner/topic scope when computing keys, and pass the pipeline's evaluation result through the submission path. Do not accept owner identity or persistence metadata from browser requests.

The default app evaluator remains the existing single-call concept evaluator. This change supplies database persistence for the fixed-rubric pipeline but does not activate that two-call workflow or increase paid AI use. Activation remains an explicit integration step for Aric, with the existing beforeAdditionalCall quota hook retained.

## Verification and boundaries

Tests use PGlite with actual migrations and mocked provider responses. They cover exact metadata round-trip, cached replay, malformed metadata rollback, canonical first-writer persistence, ownership foreign keys, permissions/RLS, repository validation, and historical migration upgrades. Recovery, linked revisions, and deletion regressions are included.

Reproduce from the repo using the compatible Node 24 runtime:

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vitest/vitest.mjs run --exclude '**/*.live.test.ts' --exclude '**/*.local.test.ts' --reporter=dot
```

Live AI and local-service acceptance tests are explicitly excluded. The live benchmark source was adjusted to strip internal metadata before validating its public result; it was typechecked but not executed.

Fresh migration and upgrade tests use in-memory PostgreSQL, not a hosted multi-connection load test. No deployment or database advisor run is claimed. Apply both migrations through the reviewed deployment workflow before deploying the updated server. Existing EXQ-101 must precede them. No commit or push was performed.

Reference: [Supabase database functions](https://supabase.com/docs/guides/database/functions) for function execution privileges and invoker behavior.

Verified results: TypeScript passed; 370 tests passed across 37 files. The focused database/evaluation regression run also passed 147 tests across 12 files.
