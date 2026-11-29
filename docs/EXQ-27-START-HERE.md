# EXQ-27: core database foundation

Prepared for Rodney Ford — updated November 21, 2026.

**Status: database implementation and hosted acceptance checks complete; ready for team review.** All 18 hosted checks passed on November 21. See EXQ-27-HOSTED-VERIFICATION.md and EXQ-27-hosted-test-results.json in the docs folder for evidence.

## Your next steps

1. Review the verification report and the SDD/Jira naming decisions below.
2. Attach the database ZIP and suggested completion comment to EXQ-27 for team review.
3. Do not rerun the migration: it is already installed in explainquest-dev. GitHub publishing remains pending your approval.

For a new, empty Supabase project only, apply supabase/migrations/20261121003747_core_schema_exq27.sql once. For read-only inspection, use supabase/verify-core-schema.sql. To repeat the hosted behavior checks, run supabase/test-core-hosted.sql as project administrator; it creates temporary IDs and rolls back all fixtures. This tests database behavior, not HTTP signup or the UI.
## What was built

| Table | Purpose |
|---|---|
| users | App profile linked to Supabase Auth; no passwords or auth credentials |
| subjects | Student-owned subject collections |
| topics | Topics linked to a subject belonging to the same student |
| reference_notes | One editable notes record per topic |
| attempts | Saved explanations, original/revision links, notes snapshots, status and unique request key |
| evaluations | One successful feedback record per attempt, including score and rubric/model/prompt metadata |

All IDs are UUIDs. New study records generate their own UUIDs; `users.id` is the existing Supabase Auth ID. All creation/update timestamps use timezone-aware types and default to `now()`; update triggers refresh `updated_at`.

Students can manage their own subjects, topics and notes. Students can read their own attempts and evaluations, but only the server can write trusted attempts/evaluations. Ownership is enforced both by row-level security and composite foreign keys. A student cannot link their topic or revision to another student's records.

## SDD and Jira naming decisions

Jira EXQ-27 explicitly requests `users`, `reference_notes` and `evaluations`. SDD §8.6 calls the corresponding concepts `profiles`, topic `reference_notes`, and `feedback`. This implementation uses the Jira table names while preserving those SDD concepts. **Teammates should query `public.users` and `public.evaluations`; no separate `profiles` or `feedback` tables exist.** Reference notes are stored separately rather than duplicated in topics.

`evaluations` stores `strengths`, `gaps`, `feedback_text`, `follow_up_question`, `match_score`, `needs_more_context`, `rubric_version`, `criterion_results`, `model_identifier` and `prompt_version`. JSON arrays are used for strengths, gaps and criterion results. The evaluator task must define and validate individual criterion objects. It must insert these columns; this migration does not add a generic `result` column.

`attempts.request_payload` is reserved for the normalized request data used by EXQ-81. The schema prevents duplicate `(user_id, request_key)` rows; the later server task still needs to handle duplicate responses and guarantee one AI invocation. Snapshots must be copied by the trusted submission handler when saving an attempt. The database does not itself call AI or copy live notes automatically.

## Deletion and later team integration

- Deleting a topic cascades to its notes, original attempts, revisions and evaluations.
- Deleting a subject cascades through its topics and their study records.
- Deleting an Auth account cascades through its app profile and all six core tables' owned records.
- Deleting only an original attempt while its revision remains is rejected. The deferred revision foreign key allows whole-topic/account deletion to succeed together.
- Quest/XP tables belong to later teammate work. Before enabling topic deletion in the finished app, EXQ-29/EXQ-94 must implement the SDD rules: cancel open quests; preserve completed quest dates and XP; null the completed quest's topic and qualifying-attempt references. Those behaviors cannot be claimed by this six-table migration. A confirmation screen is also still needed.

Initial input boundaries: subject/topic title 1–200 nonblank characters, explanation 1–10,000 characters, notes up to 50,000 characters, difficulty `beginner` or `intermediate`, integer score 0–100. These are implementation defaults for the team to review, not newly asserted SDD requirements.

## Local verification and acceptance status

Run from the project folder after installing dependencies:

```text
npm run test:db
```

The standalone database ZIP can also run `npm install` followed by `npm run test:db`. Tests use an ephemeral embedded PostgreSQL database (PGlite), never your hosted project. Results are written to `docs/EXQ-27-test-results.json`. All 14 test groups passed: migration, keys/defaults/RLS, profile creation/backfill, uniqueness, cross-owner and cross-topic links, invalid values, isolation, permitted/forbidden writes, anonymous denial, snapshots/revisions, update timestamps, and topic/subject/account deletion.

| Jira completion criterion | Evidence/state |
|---|---|
| Migration runs on Supabase | PASS: applied and recorded in Supabase migration history |
| Tables and foreign keys/cascades | PASS: hosted constraints and cascades verified; quests separately scoped |
| UUID keys and timestamps default to now() | PASS: hosted verification for all six tables |

These tests are a focused EXQ-27 check, not completion of EXQ-28's full RLS suite, EXQ-81's concurrent API test, or EXQ-30's staging student walkthrough.

Implementation references: [Supabase user profiles and signup triggers](https://supabase.com/docs/guides/auth/managing-user-data) and [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security).
