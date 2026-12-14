# ExplainQuest hosted quest rollout review

## Target and observed state

Target: `explainquest-dev`, project `nxwoiinzihpjmpdmyyrs`.

Read-only inspection found four recorded migrations, ending with `20261128170348_evaluation_retry_limits`. No quest draft tables or functions from EXQ-29/EXQ-94 were found. Counts for application users, subjects, topics, attempts and evaluations were all zero. Before rollout, match_score was NOT NULL. The target was rechecked immediately before applying changes.

## Required migration order

Apply the committed files without replaying the draft SQL:

1. `20261203042347_exq22_protect_attempt_snapshots.sql`
2. `20261212000000_exq101_protect_revision_history.sql`
3. `20261213065532_exq102_nullable_match_scores.sql`
4. `20261213065613_exq103_rubric_persistence.sql`
5. `20261213120000_exq113_quest_foundation.sql`
6. `20261213120100_exq113_daily_quests.sql`
7. `20261213120200_exq114_quest_rewards.sql`

Use the normal migration workflow so the committed migration versions are recorded accurately. Review the pending migration list before execution; stop if it differs. Expected final history: eleven migrations. Do not mark migrations applied unless their SQL has actually run successfully.

## Independent verification

Tests ran against an isolated archive of merged development, using existing installed dependencies and Node 24. These pre-rollout tests made no hosted writes or paid AI calls.

- Focused database, deletion, ownership, route, upgrade and submission tests: 7 files, 85 tests passed.
- Offline regression suite: 48 files, 455 tests passed. Live AI and opt-in local database test files excluded.
- TypeScript: `tsc --noEmit` passed.

Commands from the source directory (using the compatible Node executable):

```text
node node_modules/vitest/vitest.mjs run tests/quests-db.test.ts tests/topic-deletion-db.test.ts tests/submission-integration.test.ts tests/materials-service.test.ts tests/quest-route.test.ts tests/topic-deletion-route.test.ts tests/evaluation-migration-upgrade.test.ts --reporter=dot
node node_modules/vitest/vitest.mjs run --exclude "**/*.live.test.ts" --exclude "**/*.local.test.ts" --reporter=dot
node node_modules/typescript/bin/tsc --noEmit
```

Database tests use disposable PGlite databases and apply the migration chain. These results do not replace hosted verification or independently reproduce Aric's native PostgreSQL concurrency tests.

## Application coordination

The foundation revokes direct authenticated DELETE on subjects/topics. The merged material service uses the server client with both verified owner and record ID filters. Confirm the intended deployed application includes this deletion path before relying on it against the upgraded database. Sample Topics/Notes screens still use mock storage; migrations alone do not connect those screens.

## Post-application verification

- Confirm eleven recorded migrations, nullable score constraints, rubric storage, quest tables, RLS and service-only reward/assignment functions.
- Use disposable transactional fixtures for two owners; verify isolation and denied direct reward writes using authenticated roles.
- Complete a qualifying assigned attempt and verify exactly one 50 XP event. Repeat completion/revise and verify no duplicate reward.
- Verify unassessed, failed, unrelated and below-threshold attempts earn no XP.
- Delete an owned topic through the intended server path; verify completed rewards/progress remain and other owners are unchanged.
- Roll back fixtures and confirm cleanup. Verify deployed authenticated navigation separately.
## Completed hosted rollout — December 14, 2026

Rodney explicitly authorized applying all seven migrations to explainquest-dev. Each committed SQL file was applied successfully in the listed order through the connected Supabase migration tool. That tool generated execution-time migration versions; after successful application, the seven exact name/version pairs were reconciled to the original committed timestamps. Final history contains all eleven matching versions. Do not replay these migrations.

Hosted verification passed:
- Stable daily assignments and rejection of a foreign owner's quest at reservation.
- Authenticated owner read succeeds; another owner's quests are hidden.
- Direct client progress updates and reward deletes are denied.
- Two reserved qualifying attempts completed with exactly one XP event and 50 total XP.
- Topic deletion retains the completed quest, XP event and progress; the other owner's topic remains.
- Anonymous quest read privileges and direct authenticated topic DELETE privileges are absent.
- All five new tables have RLS enabled; match_score is nullable.
- Transactional test fixtures were rolled back. Final users, topics, attempts, quests and XP event counts are zero.

Reproducible hosted smoke SQL: supabase/test-quest-rollout.sql. Run the entire file as one transaction using an administrative SQL connection. It simulates authenticated database roles; it does not test HTTP login, the deployed UI, concurrent sessions or provider AI calls.

Security advisor returned four informational RLS-without-policy notices for server-only evaluation_limits, evaluation_retries, evaluation_usage and evaluation_rubrics. No warning/error findings were returned. These tables intentionally deny ordinary client access.
Reference: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy

The deployed application walkthrough remains separate. No Vercel deployment, Git commit or push was performed during this rollout.

## Signed-in development preview verified

On December 14, 2026, Rodney confirmed that Daily quests loaded on the new Vercel development preview after updating the branch-specific Supabase server key and redeploying. The earlier preview returned HTTP 500 when Supabase rejected its server key. This browser check covered loading Home while signed in. One-time XP awards and reward retention were verified separately in the hosted database tests.
