# EXQ-22 — Database Schema and Migration Verification

## Status

**Local verification complete — ready for final review and pull request preparation.**

Two clean resets of the final five-migration set completed successfully. After each reset, the existing core test passed 18 checks, the supplemental smoke test returned PASS, and the snapshot test completed without errors. Results below summarize the terminal and SQL Editor output supplied during verification; this document is not an automatically generated test report.

## Purpose and scope

Verify that ExplainQuest's core database can be recreated from repository migrations and supports related student records, notes, explanation attempts, and evaluations. Existing tables and migrations were reused. One migration was added to protect saved attempt snapshots; no duplicate core tables or new gamification tables were added for EXQ-22.

The ticket's `profiles` concept maps to `public.users`, and `feedback` maps to `public.evaluations`. Notes are stored in `public.reference_notes`; submitted note snapshots are stored in `public.attempts.reference_notes_snapshot`. See the [schema contract](EXQ-22-SCHEMA-CONTRACT.md) for columns, relationships, and access rules.

## Environment

- Branch: `Rodney`
- Supabase CLI: `3.4.0`
- Database: local Supabase through Docker Desktop
- Database address: `127.0.0.1:54322`
- SQL execution: local Supabase Studio SQL Editor as the database administrator

These results do not claim a hosted deployment, an HTTP authentication test, a live AI evaluation, or a complete frontend journey.

## Migration set

1. `20261121003747_core_schema_exq27.sql`
2. `20261125205936_review_queue_exq31.sql`
3. `20261125210518_submission_idempotency_exq81.sql`
4. `20261128170348_evaluation_retry_limits.sql`
5. `20261203042347_exq22_protect_attempt_snapshots.sql`

The final migration adds a trigger rejecting changes to existing attempt title and note snapshots. It permits unchanged snapshot values and updates to processing fields. New revisions remain separate records with their own snapshots.

## Reproduce the checks

From the repository root:

```powershell
npx --no-install supabase db reset --no-seed
```

CLI 3.4.0 defaults to the local stack for this command. Confirm the output identifies `127.0.0.1:54322`; do not add `--remote`. Resetting deletes local test data. No seed file is required.

After the reset, execute each entire SQL file separately in local Studio:

1. [Core database test](../supabase/test-core-hosted.sql): require PASS and 18 checks.
2. [EXQ-22 smoke test](../supabase/test-exq22-smoke.sql): require no errors, rollback, and PASS.
3. [Snapshot protection test](../supabase/test-exq22-snapshots.sql): require no errors and rollback. The test raises a PASS notice; Studio may display only “Success. No rows returned.”

Repeat the reset and all three tests. Retain terminal output and SQL results from both cycles. A final PASS row or successful ROLLBACK must never override an earlier SQL error.

## Recorded outcomes

| Check | First cycle with final migration set | Second cycle with final migration set |
|---|---|---|
| Clean local reset | Five migrations applied successfully | Five migrations applied successfully |
| Core SQL test | PASS — 18 checks | PASS — 18 checks |
| Supplemental smoke test | PASS | PASS |
| Snapshot protection test | Success; no rows returned | Success; no rows returned |
| Test fixtures | Rolled back | Rolled back |

The core script's `scope` value says “Hosted database; Auth HTTP signup and UI not exercised.” This is a hardcoded legacy label, not the target of these runs. All runs documented here were local.

During the second reset, an incorrectly placed snapshot test was skipped as an invalid migration filename. It was subsequently moved out of `supabase/migrations` and named `supabase/test-exq22-snapshots.sql`. All five actual migrations applied, and the snapshot test was executed separately. Moving the test did not change the migration set.

### Core test coverage

The 18 checks cover UUID primary keys, timestamp defaults, enabled RLS, Auth-to-profile creation, related record inserts, request-key uniqueness, one notes row per topic, one evaluation per attempt, owner-consistent foreign keys, revision relationships, valid statuses/scores, selected access restrictions, snapshot preservation, updated timestamps, deletion safeguards/cascades, and fixture cleanup.

### Supplemental smoke test coverage

- Reads back a joined topic, reference notes, attempt snapshot/request key, and feedback with expected values.
- Rejects a duplicate request key for the same user and accepts that key for another user.
- Rejects a missing parent subject and confirms no rejected topic row remains.
- Confirms editing current notes leaves the saved attempt snapshot unchanged.
- Rolls back the fixture records.

### Snapshot protection coverage

- Rejects changes to saved notes and title snapshots.
- Confirms rejected changes leave the original snapshot values intact.
- Allows processing status and evaluation-token updates.
- Allows assigning unchanged snapshot values.
- Allows a new linked revision with its own note snapshot and validates deferred constraints.

These are direct SQL checks of processing fields and revision storage, not a full HTTP retry-flow test.

## Index verification

The following read-only query was executed:

```sql
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'users', 'subjects', 'topics',
    'reference_notes', 'attempts', 'evaluations'
  )
ORDER BY tablename, indexname;
```

The 22 returned indexes include primary keys for all six tables, the unique `(user_id, request_key)` attempt key, ownership/parent lookups, attempt chronology and revision-parent indexes, the completed-attempt partial index, and unique notes-topic/evaluation-attempt indexes. This verifies index definitions and presence, not query performance.

## Boundaries

- EXQ-23 still requires its complete owner/other-user/anonymous operation matrix. Selected core-test access checks do not complete that task.
- Snapshot protection applies to normal UPDATE operations, including privileged application writes while the trigger is enabled. Administrators who can disable or alter triggers can change enforcement. The trigger does not prohibit legitimate record deletion.
- Hosted deployment, frontend acceptance, and AI-provider integration are outside these results.
- Raw logs and screenshots are not embedded in this document; the recorded outcomes summarize output reviewed during the verification session.

## Intended change set

- `docs/EXQ-22-SCHEMA-CONTRACT.md`
- `docs/EXQ-22-VERIFICATION.md`
- `supabase/migrations/20261203042347_exq22_protect_attempt_snapshots.sql`
- `supabase/test-exq22-smoke.sql`
- `supabase/test-exq22-snapshots.sql`

Saved Studio queries under `supabase/snippets/` are excluded from this change set. The named SQL files are the reproducible test sources. Review and commit these five files, then open a pull request when approved; these results alone do not indicate that anything has been pushed or merged.
