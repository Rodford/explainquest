# Week 3 milestone verification

December 13, 2026 • `aric-ai` • base `origin/development` at `bd89988`

All six stories have local implementation and test evidence. The browser demo simulates a signed-in student with intercepted HTTP responses. The database tests run separately. There is no claim of a full browser-to-Supabase run with a live evaluator. The EXQ-111 pull request attachment and team rollout coordination are still pending. Jira statuses are unchanged.

## Acceptance review

| Story | Verified behavior | Main evidence |
| --- | --- | --- |
| [EXQ-111](https://student-team-wabf4ab8.atlassian.net/browse/EXQ-111) | The prompt targets a specific gap, requests clarification for insufficient context and asks for an application when coverage is complete. Both evaluator paths use the shared schema. | `tests/evaluator-server.test.ts`, `tests/evaluation.test.ts` |
| [EXQ-112](https://student-team-wabf4ab8.atlassian.net/browse/EXQ-112) | A saved question survives persistence and retrieval. Explain shows it alongside feedback. Revision retains the selected original's question. Blank historical feedback gets a readable fallback. | `tests/quests-db.test.ts`, `tests/history-client.test.ts`, `tests/attempt-history-actions.test.tsx`, both new browser specs |
| [EXQ-113](https://student-team-wabf4ab8.atlassian.net/browse/EXQ-113) | Students receive zero to three distinct owned topics. Repeat and concurrent requests reuse a persisted batch. Assignment rows store owner, topic, date and status. RLS and service-only writes protect the records. | `tests/quests-db.test.ts`, `tests/topic-deletion-db.test.ts`, PostgreSQL concurrency exercise below |
| [EXQ-114](https://student-team-wabf4ab8.atlassian.net/browse/EXQ-114) | A linked score of 70 qualifies. Failed, null, 69, unlinked, mismatched and foreign attempts earn nothing. One completion adds 50 XP atomically. Level boundaries and a forced reward failure were tested. | `tests/quests-db.test.ts`, direct concurrent completion exercise |
| [EXQ-115](https://student-team-wabf4ab8.atlassian.net/browse/EXQ-115) | Profile timezone, UTC fallback, midnight, spring and fall DST, changed zones and retained XP are covered with deterministic dates. | `tests/quests-db.test.ts` |
| [EXQ-116](https://student-team-wabf4ab8.atlassian.net/browse/EXQ-116) | The protected interface returns saved assignments and progress. Home links to the matching practice topic and quest. After successful submission the panel reloads persisted state, updates the progress bar and retains feedback. Loading, empty, unauthorized, unavailable, mismatched and retry states are covered. | `tests/quest-route.test.ts`, `tests/daily-quests.test.tsx`, `e2e/quests.spec.ts` |

The integration branch contained a Home page and development panel but no separate dashboard widget. This scope difference was flagged before integration. The new daily quest panel uses the existing Home layout, navigation, account panel, explanation workspace and history controls. The original demo screens remain available.

**Attribution.** Week 3 builds on Dustin's explanation, account, history and revision components, Rodney's verified identity, attempt persistence and EXQ-94 deletion contract, and Aric's evaluation and EXQ-29 work. The database field, history mapping, shared feedback rendering and prior-attempt selection were already present. EXQ-112 adds the missing-question fallback, authenticated history wiring and regression checks. The first migration identifies its three draft sources inline. The EXQ-29 fixture uses a different day for the completed assignment to satisfy the new uniqueness rule.

## Contracts and decisions

**Feedback.** A new `followUpQuestion` must be a trimmed string of 1–2,000 characters. Missing, blank, malformed or oversized values fail validation. The prompt is responsible for semantic relevance. Mocked provider tests verify the instructions and returned question, without measuring live output quality. Sparse notes trigger local clarification. The response keeps `matchScore` null whenever context is insufficient. The database stores `follow_up_question`. Older missing questions display “No follow-up question was saved for this attempt.”

**Score.** The historical design used accuracy 40%, coverage 30%, clarity 20% and depth 10%. Production uses equal concept weights, with full, half or zero credit, rounded to a percentage. Week 3 leaves that formula unchanged. See [project context](PROJECT-CONTEXT.md#scoring-decision).

**Assignment.** `POST /api/quests` uses the verified bearer identity and a server clock. It returns `date`, `timezone`, `quests`, `xp`, `level` and `levelSize` with private, no-store caching. Only `?quest=<uuid>` is accepted for selection. The selected quest must belong to that day's assignments before notes are read through the owner's client. The server supplies the user ID to the restricted `daily_quests` RPC. Neither the date nor owner is taken from browser input.

Every existing owned topic is eligible. A deterministic hash of topic ID and date orders candidates, with topic ID breaking ties. A per-student transaction lock protects creation. The first nonempty batch stays fixed for the date. Adding a topic after an empty result allows a fresh selection. Deletion cancels open quests and detaches completed ones while retaining rewards. A removed topic is not replaced in an existing batch.

**Local date.** PostgreSQL reads `public.users.timezone`, accepting UTC or named IANA zones such as `America/Chicago`. Blank, missing and unrecognized values fall back to UTC. Each request converts the current instant to the profile's calendar date. Rollover happens on the next request, with no cron job or deletion. Chicago's 23-hour spring day, New York's 25-hour fall day and Tokyo midnight were tested. Changing zones can expose a different calendar day's assignments immediately. Returning to a previous date reuses its rows and rewards. Limits apply per local date, with no rolling 24-hour cap.

**Completion.** The optional UUID `questId` is stored with the original immutable submission payload. At reservation the owner, topic, open state and local date must match. A retry retains that reservation even across midnight. A fresh submission needs an eligible assignment. A revision without a quest ID earns no quest XP. Completion reads the persisted evaluation after the attempt transitions to completed. Only the winning open-to-completed update creates an XP event and increments progress. One event per quest and one qualifying quest per attempt are enforced by database constraints. Clients have no write privilege on reward tables. Level is `1 + floor(xp_total / 100)`. The progress bar uses XP within the current level. The tests check totals of 0, 50, 100 and 150.

## Local verification results

| Check | Observed result |
| --- | --- |
| `npm.cmd test` | 446 passed, 33 skipped, 0 failures across 54 files. The 33 include 10 local Supabase cases run separately and 23 opt-in live AI cases. |
| Local Supabase Auth and materials | All 10 passed against loopback with disposable users. The standalone PowerShell runner was disabled by execution policy, so the same guarded environment was supplied directly to Vitest. |
| Chromium development suite | All 5 passed on an isolated loopback development server. Quest and revision walkthroughs used fixtures. |
| Production browser cross-check | Both Week 3 walkthroughs passed. Overall 4 of 5 passed in this extra run. The original missing-notes playground case requires the development-only evaluator, which intentionally returns 404 in production. Both server modes rejected an anonymous quest POST with 401. |
| `npm.cmd run test:db` and `npm.cmd run test:review` | 14 core database checks and 8 review queue checks passed. The review fixture covers 13 scenarios and a 20,000-attempt data set. |
| EXQ-29 and migration chain | All eight EXQ-29 assertions passed inside a rollback transaction as part of Vitest. Completed and open fixtures use different days to honor the unique assignment constraint. All 11 migrations applied in order in PGlite and in a disposable PostgreSQL 17.12 database. |
| `npm.cmd run test:env` | 12 checks passed with synthetic values, including negative build cases and a client leak canary. Existing tracked reports were preserved. |
| `npm.cmd run build`, `npm.cmd run typecheck`, `npm.cmd run audit:client` | Next.js 16.4.6 webpack production build succeeded with 21/21 pages generated. TypeScript passed. All 53 inspected client artifacts passed the secret audit. |
| Lint | Oxlint 1.97.0 reported no issues in the 24 changed TypeScript and TSX files. All 153 files checked with zero errors and one existing unused mock parameter warning in `src/lib/revision-client.ts`. The unrelated rename was removed in review. There is no repository lint script. |

**Final review rerun.** The nine focused evaluator, feedback, material, quest and deletion test files passed 106/106. These are included in the 446 default passes. The default suite, typecheck, build and client audit were rerun. The 10 loopback Supabase cases and native contention exercise are earlier Week 3 results. All five Chromium cases passed again. The Windows Playwright web server stayed open during teardown, so a second run used that same server with a temporary runner configuration and exited cleanly. The temporary configuration was removed.

**Concurrency and rollback.** A one-off local test created an empty scratch database, applied the migration chain with simulated Auth tables and opened eight independent PostgreSQL sessions under the service role. All eight returned identical assignments for a student with eight topics. Four attempts were reserved for one quest. One transaction completed an attempt and held the lock until seven competing completion requests were observed waiting. After commit, all eight calls finished with four saved evaluations, one completed quest, one XP event and 50 total XP. Deleting the parent subject retained 50 XP. The scratch database was removed. The automated PGlite test separately injects a failing XP constraint, verifies that the evaluation and completion rolled back with zero XP, then successfully retries. PGlite queues requests on one connection, so the separate native exercise provides the lock contention evidence.

## Browser demonstration without paid calls

Use a new PowerShell window with Node.js 24. These process-only settings mirror CI and keep the demo independent of the values in `.env.local`. Close this window after the demo. The synthetic keys cannot sign in to Supabase.

```powershell
Set-Location C:\ExplainQuest
if (!(Test-Path .\node_modules\.bin\playwright.cmd)) { npm.cmd ci }
.\node_modules\.bin\playwright.cmd install chromium
$env:NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321'
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = 'ci-test-anon-key'
$env:SUPABASE_SERVICE_ROLE_KEY = 'ci-test-service-role-key'
$env:OPENAI_API_KEY = 'ci-test-openai-key'
$env:OPENAI_MODEL = 'gpt-4o-mini'
npm.cmd run test:e2e -- e2e/feedback.spec.ts e2e/quests.spec.ts --headed --workers=1
```

Leave port 3100 free. Playwright starts Next.js there, creates fresh browser contexts and supplies disposable fixture responses. No sign-in, database migration or provider account is needed. For a presentation, replace `--headed --workers=1` with `--debug` and use **Step over** in the Playwright Inspector. Use **Resume** to finish. If the runner stays open after both checks finish, use Ctrl+C in that window only.

1. In the History fixture, select the second Loops attempt. Confirm “What happens if the condition never becomes false?” stays visible after **Revise this attempt**. Select the first attempt and verify the clarification replaces the previous question.
2. In the quest fixture, Home starts at level 1 and zero XP. Select **Loops**. The URL carries both topic and quest UUIDs. The test posts an explanation to a mocked endpoint and checks both IDs.
3. The fixture returns 70 and “How could a loop run forever?” The bar advances to 50. Return Home and verify **Loops · Completed** and **Level 1 · 50 XP**. Open that quest's **History**, select the completed attempt and choose **Revise this attempt**. The original explanation and question should be visible together.

For a separate manual demo, wait for Playwright to exit. With the same process settings run `npm.cmd run dev -- --hostname 127.0.0.1 --port 3000`. Open [sample history](http://127.0.0.1:3000/history?topic=t1) to demonstrate the original question and revision. The Home page will ask for sign-in because Playwright's quest responses only exist during its test. Stop the server with Ctrl+C.

To demonstrate actual persistence separately, run `npm.cmd run test:unit -- tests/quests-db.test.ts tests/topic-deletion-db.test.ts --reporter=verbose`. These tests create disposable students, subjects, topics and attempts in memory, apply all migrations, simulate evaluation responses and close the database on completion. They do not need Docker or hosted credentials.

**Real-account limitation.** A new account cannot populate real quests through the sample Topics and Notes screens. The existing authenticated material endpoints can save a subject, topic and notes through `POST /api/materials/subjects`, `POST /api/materials/topics` and `POST /api/materials/reference-notes`. Real practice uses `/account/live`, the Home quest link and that quest's History link. It needs a migrated Supabase instance and an owned topic with enough reference notes. Fewer than 30 words produce a clarification and no XP. The mock screens do not block the fixture-based acceptance criteria, but they block self-service setup from a blank account. A normal submission with sufficient notes can call the paid provider.

## Rollout boundary

No hosted data was modified. Coordinate migration rollout with Rodney before enabling the hosted quest flow. The three new migrations incorporate EXQ-94 deletion safeguards and the EXQ-29 extension. Check for independently installed draft tables first. Applying the original drafts again would duplicate objects. Browser deletes are revoked, so verified owner-filtered server deletes handle material removal. The authenticated quest path needs saved topics and sufficient reference notes. The existing sample topic and notes screens still use mock storage. No redesign, adaptive ranking, badge logic or streak logic was introduced.
