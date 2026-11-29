# EXQ-27 — completed database verification

Verified November 21, 2026 (America/New_York).

**Outcome: the six-table database implementation meets EXQ-27's three acceptance criteria and is ready for team review.** No GitHub push was made and no Jira status was changed. The published blog was not edited.

Project: **explainquest-dev**, US East, PostgreSQL 17.12.
[Open Supabase](https://supabase.com/dashboard/project/nxwoiinzihpjmpdmyyrs)

## Acceptance criteria

| Criterion | Result and evidence |
|---|---|
| Migration runs successfully on Supabase | PASS: migration 20261121003747_core_schema_exq27 applied successfully and recorded in migration history |
| Six tables have defined foreign keys and required core deletion cascades | PASS: schema inspection plus hosted topic, subject and Auth-account deletion tests; ownership and revision constraints tested |
| UUID primary keys and timestamps default to now() | PASS: all six UUID primary keys and twelve timezone-aware timestamp defaults verified; generated IDs and update timestamp trigger exercised |

## Hosted behavioral testing

The repeatable script supabase/test-core-hosted.sql passed **18 checks directly in Supabase**. It exercised the Auth insert/profile trigger, six-table write chain, linked revisions, duplicate keys, evaluation uniqueness, invalid values, student isolation, allowed profile/topic edits, forbidden browser attempt/evaluation writes, anonymous access denial, original text/notes snapshots, update timestamps and deletion cascades.

Two temporary Auth records were inserted without passwords or email delivery. Student identities were simulated using PostgreSQL roles and claims to exercise the installed policies. All fixtures were inside a subtransaction that rolled back. An independent follow-up query confirmed zero rows in Auth users and all six application tables, matching the pre-test counts. No existing user records were targeted.

Supabase's security advisor returned **no findings** after testing. The earlier local PostgreSQL integration suite passed all 14 checks. Raw hosted evidence is saved in EXQ-27-hosted-test-results.json. Earlier installation evidence remains in EXQ-27-hosted-evidence.json.

## Team handoff and limits

- Jira users implements the SDD profile concept; Supabase auth.users owns authentication. The application profile ID comes from Auth.
- Jira evaluations implements SDD feedback. Reference notes are a separate table, with one optional row per topic.
- Teammates must use the installed names and explicit evaluation columns. There is no generic evaluation result column.
- EXQ-81 still needs server coordination and the one-AI-call concurrent-request test; this ticket supplies the uniqueness constraint.
- HTTP signup/login, browser sessions, AI evaluation and the full student walkthrough were not exercised. These are separate authentication/integration work, including EXQ-30.
- EXQ-29/EXQ-94 must implement quest/XP retention: cancel open quests; detach completed quest references and preserve awards. Those additional tables do not block the six-table scope of EXQ-27, but must be integrated before accepting the full deletion workflow.
- Do not rerun the migration on this project; it is already installed.

## Suggested Jira completion comment

Implemented EXQ-27 and verified the migration in explainquest-dev (US East). All six requested tables have UUID primary keys, timezone-aware created_at/updated_at defaults of now(), ownership foreign keys and core deletion cascades. On November 21, 2026, all 18 hosted database acceptance checks passed, including profile trigger creation, revision linking, duplicate constraints, student isolation and topic/subject/account cascades. Temporary data was rolled back; independent inspection confirmed original zero-row counts. Supabase security advisor returned no findings. Fourteen local database checks also passed. Migration, repeatable hosted test and evidence are attached. Ready for team review; GitHub handoff remains pending Rodney's approval. Quest/XP integration and the full application walkthrough remain separate tickets.
