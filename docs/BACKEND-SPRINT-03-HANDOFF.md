# Backend sprint 03 — feedback, revision and history
Prepared November 28, 2026. This report supersedes the rollout status in sprint 01 and 02 reports. No GitHub push or public deployment was performed.

## What is implemented
- /attempts: account sign-in, saved history with pagination, feedback details, linked revision editor, explicit failed-evaluation retry and cooldown messages.
- /attempts/demo: fictional records and simulated actions for review without credentials or paid AI calls. Reloading resets the sample.
- Comparison highlights added/removed text and shows percentage-point changes only when both results are comparable. It does not invent concept counts.
- Feedback includes strengths, gaps, summary, follow-up question and a warning when more context is needed.
- Revision creates a separate linked attempt; retry evaluates the existing saved attempt. Duplicate clicks are guarded in the browser and by database reservations.
- Student data reads are scoped to the signed-in owner. Identity changes clear the visible attempt and comparison state.
- Source includes the existing foundation, validation, review queue and idempotency work, as well as this UI.

## Development database rollout
Applied 20261128170348_evaluation_retry_limits to explainquest-dev (US East). The project had no attempts or active processing records before rollout. The matching SQL is under supabase/migrations.

Hosted checks used temporary synthetic accounts and records:
- Five parallel retry reservations: one winner and four duplicate responses.
- Eight parallel quota requests at a limit of five: five admitted and three PT429 responses.
- Old-worker completion was rejected; old-worker failure did not overwrite the new worker.
- Current-worker completion saved one evaluation for the same attempt.
- Temporary users and their attempts, evaluations, usage and retry records were removed; final counts were zero.

Raw hosted results are in BACKEND-SPRINT-03-hosted-evidence.json. These checks exercised database functions, not a live OpenAI request.

The database advisor reports RLS without browser policies on the three service-only quota/retry tables. This is intentional: browser privileges are revoked and server access is controlled through authenticated routes. It also reports that leaked-password protection is disabled; that project setting was not changed.

## Verification
- TypeScript and all 97 automated tests passed.
- Production build and environment-validation checks use synthetic credentials, not production secrets.
- Browser-secret audit verifies private key names and synthetic secret values are absent from client artifacts.
- Manual browser check: sample history and feedback rendered, a new revision was saved separately, and comparison displayed the original/revised text with a +25 percentage-point sample change.
- Full authenticated browser workflow, live provider behavior and mobile-browser acceptance remain pending.

## Review locally
1. Run npm ci.
2. Copy .env.example to .env.local and configure the approved development values. Never share or commit .env.local.
3. Run npm run check and npm run build.
4. Run npm start and open /attempts/demo to review the sample, or /attempts to use an existing development account.

The current local preview was built with synthetic settings. Its sample page works, but account sign-in requires rebuilding with real development configuration. Demo results are clearly marked as simulated.

## Jira status
| Ticket | Current recommendation |
| --- | --- |
| EXQ-89 — results view | In Progress: implemented; authenticated acceptance pending |
| EXQ-90 — retry handling | In Progress: local and hosted database checks passed; live provider acceptance pending |
| EXQ-91 — usage limits | In Progress: hosted contention checks passed; application-level acceptance pending |
| EXQ-92 — linked revisions | In Progress: route, editor and preservation checks implemented; live journey pending |
| EXQ-93 — history and comparison | In Progress: route/UI and sample review complete; authenticated acceptance pending |
| EXQ-94 — deletion and quest safeguards | To Do: integrate with the team's quest/reward schema |
| EXQ-30 — full end-to-end journey | Pending registration, subject/topic/note UI and live evaluator integration |
| EXQ-82 — environment setup | Local validation implemented; approved live settings and Vercel configuration still pending |

## Remaining integration work
Connect the teammate-owned registration, study-material and initial explanation screens to these routes. Confirm live evaluation credentials, model and rubric with the team. Then run registration → subject/topic → notes → explanation → feedback → revision → comparison on staging, including a failed evaluation, retry and quota response.

Limits are provisional: five evaluation starts per rolling minute and fifty per UTC day. Additional automatic provider dispatches consume allowance. Cached/duplicate requests do not. There is no exactly-once external billing guarantee after an ambiguous provider failure.

A worker that dies while processing is not automatically reclaimed; operator recovery or a durable worker design is still needed. Configure usage-row retention before long-term production use.

## Package
ExplainQuest-Backend-Sprint-03.zip contains the complete current local source and documentation. It excludes dependencies, generated build output and local secrets. Earlier handoff documents are retained as historical records; use this report for current status.

