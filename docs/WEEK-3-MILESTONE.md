# Week 3 milestone verification

December 13, 2026 • `aric-ai` • base `origin/development` at `bd89988`

Manual browser verification passed for daily quests, follow-up questions, revision persistence, XP rewards, duplicate reward prevention and leveling. The signed-in walkthrough used local Supabase and offline feedback. A separate Chromium run exercised real application endpoints without intercepted responses. The fixture suite remains available for automated UI checks. No live model quality test was performed.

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
| Vitest coverage with local Supabase enabled | 465 passed, 23 live AI tests skipped, 0 failures across 54 files. The 10 local Supabase cases are included in the total. |
| Local Supabase Auth and materials | All 10 passed against loopback with disposable users. The standalone PowerShell runner was disabled by execution policy, so the same guarded environment was supplied directly to Vitest. |
| Chromium development suite | All 5 passed. The automated quest and revision specs use fixtures. |
| Persisted browser walkthrough | Loops earned 50 XP. Revising the explanation raised the score from 75 to 100 without another award. Stacks reached level 2 at 100 XP. Queues reached 150 XP. Reload preserved progress. |
| Production browser cross-check | Both Week 3 walkthroughs passed. Overall 4 of 5 passed in this extra run. The original missing-notes playground case requires the development-only evaluator, which intentionally returns 404 in production. Both server modes rejected an anonymous quest POST with 401. |
| `npm.cmd run test:db` and `npm.cmd run test:review` | 14 core database checks and 8 review queue checks passed. The review fixture covers 13 scenarios and a 20,000-attempt data set. |
| EXQ-29 and migration chain | All eight EXQ-29 assertions passed inside a rollback transaction as part of Vitest. Completed and open fixtures use different days to honor the unique assignment constraint. All 11 migrations applied in order in PGlite and in a disposable PostgreSQL 17.12 database. |
| `npm.cmd run test:env` | 12 checks passed with synthetic values, including negative build cases and a client leak canary. Existing tracked reports were preserved. |
| `npm.cmd run build`, `npm.cmd run typecheck`, `npm.cmd run audit:client` | Next.js 16.4.6 webpack production build succeeded with 21/21 pages generated. TypeScript passed. All 53 inspected client artifacts passed the secret audit. |
| Lint | Oxlint 1.97.0 reported no issues in the 24 changed TypeScript and TSX files. All 153 files checked with zero errors and one existing unused mock parameter warning in `src/lib/revision-client.ts`. The unrelated rename was removed in review. There is no repository lint script. |

**Integration fixes.** A fresh PowerShell session cleared inherited placeholder credentials. Seven pending migrations brought the existing local database to 11 applied migrations without resetting it. An anonymous quest request returned 401 and an authenticated request returned 200. The quest component now ignores late responses after cleanup. The clean Chromium run showed no unhandled AbortError.

**Evaluator isolation.** The offline module is server-only. It runs only in development with the exact loopback URL and an explicitly listed topic ID. Regression tests use a mocked provider to confirm that production, a nonlocal database, an absent allowlist and an unlisted topic all take the normal evaluation path.

**Concurrency and rollback.** A one-off local test created an empty scratch database, applied the migration chain with simulated Auth tables and opened eight independent PostgreSQL sessions under the service role. All eight returned identical assignments for a student with eight topics. Four attempts were reserved for one quest. One transaction completed an attempt and held the lock until seven competing completion requests were observed waiting. After commit, all eight calls finished with four saved evaluations, one completed quest, one XP event and 50 total XP. Deleting the parent subject retained 50 XP. The scratch database was removed. The automated PGlite test separately injects a failing XP constraint, verifies that the evaluation and completion rolled back with zero XP, then successfully retries. PGlite queues requests on one connection, so the separate native exercise provides the lock contention evidence.

## Local interactive walkthrough with persisted data

Use a fresh PowerShell window for the real app. The synthetic values in the fixture section below override `.env.local` if they are still present in the shell. Never use them for the signed-in walkthrough.

1. Confirm Docker is running the local ExplainQuest Supabase stack with all 11 migrations. Use `http://127.0.0.1:54321` for Supabase and the matching local publishable and secret keys in the ignored `.env.local`. Never share secret keys.
2. If the dev server is already running on port 3000, open [Student account](http://localhost:3000/account/live). Otherwise, from `C:\ExplainQuest`, run `npm.cmd run dev -- --hostname 127.0.0.1 --port 3000`. The ordinary Account page is a demo.
3. Use the separately supplied disposable login. The two walkthrough accounts have saved Loops, Queues and Stacks topics, reference notes, and the America/Chicago profile timezone. The manual account and the verification account have independent progress.
4. On Home, open **Loops**. Submit “A while loop repeats its body while the condition is true.” The offline walkthrough returns 75, asks about the condition becoming false and awards 50 XP.
5. Use the **History** link beside Loops. Select the completed attempt and **Revise this attempt**. Add “The loop exits when the condition becomes false.” Submit the revision. The linked score rises to 100 and the same quest earns no second reward.
6. Open **Stacks** from Home. Submit “A stack is last in, first out. Pop removes the most recently added item.” Verify Level 2 and 100 XP after refreshing. The bar resets to zero toward the next level.

Only development requests to the loopback Supabase URL for topic UUIDs listed in the server-only `EXQ_LOCAL_DEMO_TOPIC_IDS` setting use the small rule-based examples. They are labeled `local-demo` in saved feedback metadata. Authentication, notes, attempts, revisions and XP use the real application and database. This is not a live model quality test. The account and topic IDs are local data and are not included in Git. Other topics use the normal evaluation path and may incur provider costs if a live key is configured.

## Isolated browser fixtures without paid calls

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

Close the fixture PowerShell window before starting the signed-in app. For the separate mock revision screen, open [sample history](http://localhost:3000/history?topic=t1) on the running app. The Playwright quest responses exist only during the test.

To demonstrate actual persistence separately, run `npm.cmd run test:unit -- tests/quests-db.test.ts tests/topic-deletion-db.test.ts --reporter=verbose`. These tests create disposable students, subjects, topics and attempts in memory, apply all migrations, simulate evaluation responses and close the database on completion. They do not need Docker or hosted credentials.

**Real-account limitation.** A new account cannot populate real quests through the sample Topics and Notes screens. The existing authenticated material endpoints can save a subject, topic and notes through `POST /api/materials/subjects`, `POST /api/materials/topics` and `POST /api/materials/reference-notes`. Real practice uses `/account/live`, the Home quest link and that quest's History link. It needs a migrated Supabase instance and an owned topic with enough reference notes. Fewer than 30 words produce a clarification and no XP. The mock screens do not block the fixture-based acceptance criteria, but they block self-service setup from a blank account. A normal submission with sufficient notes can call the paid provider.

## Week 4 follow-up

The offline evaluator uses a few phrase patterns for Loops, Stacks and Queues. A correct paraphrase can miss those patterns and receive partial or zero credit. For example, “The newest item comes out first” describes stack order without matching the fixture's main rule. Improving paraphrase recognition and adding equivalent-wording examples are deferred to Week 4. This limitation applies to the offline walkthrough. Production concept scoring is unchanged.

## Rollout boundary

No hosted data was modified. Coordinate migration rollout with Rodney before enabling the hosted quest flow. The three new migrations incorporate EXQ-94 deletion safeguards and the EXQ-29 extension. Check for independently installed draft tables first. Applying the original drafts again would duplicate objects. Browser deletes are revoked, so verified owner-filtered server deletes handle material removal. The authenticated quest path needs saved topics and sufficient reference notes. The existing sample topic and notes screens still use mock storage. No redesign, adaptive ranking, badge logic or streak logic was introduced.
