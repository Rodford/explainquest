# EXQ-94 — topic deletion and reward preservation
Updated November 29, 2026. Status: implemented and tested locally; sample browser acceptance passed. In Progress pending schema integration and hosted verification.

## Delivered
- GET /api/topics/{id} returns an owner-scoped, read-only deletion preview.
- DELETE /api/topics/{id} requires JSON {"confirm":true,"expectedTitle":"Loops"} and a valid student bearer token.
- Ownership comes from verified authentication, never from the submitted body.
- A renamed topic returns 409 and requires a fresh review. Missing and inaccessible topics both return 404.
- The confirmation panel identifies the topic and related records, explains permanence, requires the exact topic name, and offers Cancel.
- Cancel only closes the panel. It does not call DELETE.
- Successful deletion removes that topic's visible history entries and closes the selected attempt.
- A database transaction removes notes, original/revised attempts and evaluations; open quests become cancelled; completed quests retain their dates and XP while their topic and qualifying-attempt links become null.
- Earned XP, user_progress totals/streaks and evaluation usage remain unchanged by topic deletion.
- A trigger also protects rewards during server-side subject deletion.
- Full account deletion still removes the student's quest, reward, progress and usage records.

## Local proposed schema
The hosted project did not contain quests, xp_events or user_progress when inspected. Two candidate SQL files are included, in order:
1. supabase/drafts/exq94_01_quest_contract.sql
2. supabase/drafts/exq94_02_topic_deletion.sql

These are intentionally not active migrations and have NOT been applied to hosted Supabase. Normal migration application alone will not enable these endpoints yet.

The first file is the minimum SDD section 8.6 structure needed to test deletion. It is not completion of EXQ-29: achievements, quest scheduling, award eligibility and the full quest-completion transaction are outside this package. Reconcile with the team's EXQ-29 implementation before rollout. Do not run the CREATE TABLE statements over an independently created quest schema.

Contract decisions:
- Quest status values: open, completed, cancelled.
- quests owns user_id, nullable topic_id/qualifying_attempt_id, quest_date and completed_at.
- xp_events has a unique quest_id and explicit user_id for ownership checks.
- user_progress preserves xp_total, streak_count and last_qualified_date.
- Cross-user and cross-topic references are constrained by database foreign keys.
- Students can read their own quest/reward/progress rows but cannot write rewards.
- Server-only deletion functions use invoker privileges and an empty search path.

## Important integration changes
Browser DELETE permission is revoked on topics AND subjects. This closes a bypass around the protected server workflow. EXQ-86 must use the authenticated deletion endpoint for topics. A future subject-delete interface must have its own explicit confirmation and server-side ownership checks; this package does not supply that endpoint.

The current confirmation panel is reachable from an existing attempt in /attempts. The reusable TopicDeletion component should also be placed in the teammate-owned topic editor so topics with no attempts can be deleted through the UI. The API already handles empty topics.

The future quest-completion transaction should lock the topic before its quest/attempt rows, verify current ownership and completion eligibility, and award XP atomically. The deletion path locks the topic and detaches quests before cascading study records. Hosted contention between independent completion and deletion transactions still needs verification once the completion implementation exists.

Preview counts are informational and can change before confirmation; the panel explicitly says all topic records, including newly saved ones, will be removed. Topic names must still match at deletion time.

If the network fails after submission, the UI does not claim that nothing changed. It requires another preview to establish the current topic state. Repeating a completed deletion returns 404.

## Verification
TypeScript and all 111 automated tests passed, including 14 dedicated EXQ-94 checks:
- Nonmutating preview/cancel path.
- Cascaded study-data deletion and retained quest/reward/progress state.
- Foreign/missing topic denial without owner changes.
- Renamed topic conflict.
- Full transaction rollback after injected failure.
- Subject cascade preservation and account cascade cleanup.
- Browser table/function privilege restrictions.
- Ownership foreign keys and unique reward constraint.
- Actual row-level read isolation.
- Complete deletion using service_role rather than database-owner privileges.
- GET route ownership and no-store caching.
- Explicit confirmation, strict body validation and rejection of injected user IDs.
- Authentication/ID rejection before privileged access.
- Safe HTTP errors without private database details.

Production build and environment checks passed after the application changes. The client audit checked 35 browser artifacts, found no private key names or supplied synthetic secrets, and detected the deliberately injected audit-test secret.

These database tests use isolated PGlite PostgreSQL, not the hosted project. They do not prove hosted multi-connection concurrency or a full authenticated browser journey. Manual browser verification passed on November 29 in /attempts/demo: the warning showed the topic name and deletion scope; the Delete button was disabled before exact-name confirmation; Cancel retained both saved loop attempts; confirming with the exact name removed the topic history entries and showed the sample success notice. These simulated interactions did not delete hosted account data or verify real XP persistence; the database tests cover reward preservation locally.

## Review and rollout
1. Review the source package. No GitHub push has been made.
2. Reconcile the proposed quest/reward structure with EXQ-29 and update tests if the contract changes.
3. Generate migration files through the team's Supabase workflow from the reviewed SQL. Apply to development only after reviewing affected permissions and existing data.
4. Run npm ci and npm run check. Configure real development variables locally; never commit .env.local.
5. Build and run the app with approved development settings. /attempts/demo uses simulated, reset-on-reload records; /attempts uses real account data.
6. Add the panel to the topic editor. With disposable development fixtures, verify Cancel; confirmed deletion; another user's denial; retained completion dates, XP and progress; and the deletion-versus-completion race.
7. Mark EXQ-94 Done after hosted and UI acceptance. Keep EXQ-89 through EXQ-93 In Progress until their live signed-in evaluation journey is verified.

## Package contents
ExplainQuest-Backend-Sprint-04.zip is the full current local source, tests and handoff documentation. Dependencies, generated builds and local credentials are excluded. Earlier reports are historical; this document supersedes their EXQ-94 status.


