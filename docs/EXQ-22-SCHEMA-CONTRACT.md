# EXQ-22 — Core database contract

This contract covers the existing core schema plus the EXQ-22 snapshot safeguard. The final migration set is:

1. `20261121003747_core_schema_exq27.sql`
2. `20261125205936_review_queue_exq31.sql`
3. `20261125210518_submission_idempotency_exq81.sql`
4. `20261128170348_evaluation_retry_limits.sql`
5. `20261203042347_exq22_protect_attempt_snapshots.sql`

Reuse the existing table names rather than creating duplicate profiles or feedback tables. No new gamification tables are part of EXQ-22.

## Names and ownership

| Ticket concept | Database table | Ownership |
|---|---|---|
| Profiles | `public.users` | `id` references `auth.users.id` |
| Subjects | `public.subjects` | `user_id` |
| Topics | `public.topics` | `user_id`; parent subject must have the same owner |
| Topic notes | `public.reference_notes` | `user_id`; parent topic must have the same owner |
| Attempts | `public.attempts` | `user_id`; parent topic must have the same owner |
| Feedback | `public.evaluations` | `user_id`; parent attempt must have the same owner |

## Shared columns

All six tables have a UUID primary key `id` and non-null `created_at` / `updated_at` timestamps (`timestamptz`, default `now()`). Update triggers refresh `updated_at`. IDs default to `gen_random_uuid()` except profile IDs, which come from Auth. An Auth insert trigger creates the profile. Credentials belong to Auth, not the public profile table.

## Table columns

The following lists supplement the shared columns above. All are non-null unless explicitly described as nullable.

| Table | Columns and database rules |
|---|---|
| `users` | `display_name text` defaults to empty, maximum 200 characters; `timezone text` defaults to `UTC` (no database timezone-format check). |
| `subjects` | `user_id uuid`; `name text`, trimmed length 1–200. |
| `topics` | `user_id uuid`; `subject_id uuid`; `title text`, trimmed length 1–200. |
| `reference_notes` | `user_id uuid`; unique `topic_id uuid`; `content text`, defaults to empty, maximum 50,000 characters. A topic may have no notes row. |
| `attempts` | `user_id uuid`; `topic_id uuid`; `explanation_text text`, trimmed length 1–10,000; `difficulty text`: `beginner` or `intermediate`; nullable `prior_attempt_id uuid`; `topic_title_snapshot text`; `reference_notes_snapshot text` defaults to empty; `status text` defaults to `pending`, allowed values `pending`, `processing`, `completed`, `failed`; `request_key uuid`; `request_payload jsonb` must be an object; `evaluation_token uuid` defaults to `gen_random_uuid()` (added by retry migration). |
| `evaluations` | `user_id uuid`; unique `attempt_id uuid`; `strengths`, `gaps`, `criterion_results` are JSONB arrays; `feedback_text` and `follow_up_question` are text; `match_score integer` 0–100; `needs_more_context boolean`; `rubric_version`, `model_identifier`, `prompt_version` are nonblank text. |

## Relationships and snapshots

- `(user_id, request_key)` is unique on attempts. Another user may use the same request key.
- A revision references another attempt with the same topic and owner and cannot reference itself. The parent foreign key is deferred; removing an original alone while a revision remains is rejected at constraint-check/commit time.
- Deleting a subject cascades its topics; deleting a topic cascades its notes, attempts, and evaluations. Deleting an Auth user cascades the owned core records.
- Snapshot columns preserve the submitted topic title and notes independently of later topic/notes edits. Browser roles cannot write attempts or evaluations. Revisions are separate linked rows.
- The `protect_attempt_snapshots` trigger rejects UPDATE operations that change `topic_title_snapshot` or `reference_notes_snapshot`, using SQLSTATE `23514`. It allows unchanged snapshot values, processing/status and evaluation-token updates, and INSERT operations for new linked revisions. The focused SQL test verifies these behaviors.
- **Administrative boundary:** snapshot protection applies while the trigger is enabled, including normal privileged application writes. Administrators able to disable or alter triggers can change enforcement. This safeguard does not prohibit record deletion.

## Access contract

Authenticated clients can read their own core records. They may create/update/delete their own subjects, topics, and reference notes, and update their own profile display name/timezone. Attempts and evaluations are server-managed writes. Anonymous clients lack core-table access. EXQ-23 separately requires the complete two-user operation matrix; the existing smoke test is not a substitute.

## Index coverage

Core migrations provide primary/unique indexes, owner lookups for subjects/notes/evaluations, subject-owner and user-subject topic indexes, topic-owner/revision-parent attempt indexes, and chronological attempt history indexes. The review migration adds a completed-attempt partial index. One notes row per topic and one evaluation per attempt are enforced by unique indexes. Index presence is verified separately from performance.

## Local verification

1. From the repository root, run `npx --no-install supabase db reset --no-seed`. CLI 3.4.0 defaults to local; confirm the local target and never add `--remote` for this procedure.
2. In local Studio SQL Editor, run the entire `supabase/test-core-hosted.sql`. Require PASS and 18 checks. Its hardcoded hosted label does not describe these local runs.
3. Run the entire `supabase/test-exq22-smoke.sql`. Require no SQL errors, PASS, and rollback.
4. Run the entire `supabase/test-exq22-snapshots.sql`. Require no errors and rollback. Studio may report only “Success. No rows returned”; the script also raises a PASS notice.
5. Repeat the reset and all three tests, retaining results from both cycles.

Both cycles of the final five-migration set passed in the supplied local verification output. See [EXQ-22-VERIFICATION.md](EXQ-22-VERIFICATION.md) for the reproduction procedure, results, and limitations.

The supplemental smoke test explicitly reads back related notes, snapshot/request-key, and feedback values, verifies per-user uniqueness, rejects a missing parent, and checks snapshot preservation after notes edits. The snapshot test verifies direct edits are rejected while normal processing-field updates and new revisions remain possible. Fixtures are rolled back.

These results do not establish hosted deployment readiness, query performance, HTTP retry behavior, or EXQ-23's complete access matrix.
