# ExplainQuest

**Learn it. Explain it. Master it.** Students explain an idea in their own words, compare their reasoning with saved reference notes, and revise in response to feedback.

Verified on December 13, 2026 against [development at bd89988](https://github.com/Rodford/explainquest/commit/bd89988) and the Week 3 working changes on `aric-ai`. Treat this as a dated handoff. The [Week 3 record](WEEK-3-MILESTONE.md) lists evidence and remaining integration work.

## Ownership and conventions

| Area | Coordination |
| --- | --- |
| Aric | Evaluation, learning rules, quests and XP |
| Dustin | Frontend, shared screens and application integration |
| Rodney | Database, authentication, ownership and persistence |

The [repository](https://github.com/Rodford/explainquest) uses `development` for integration. Check the working tree before changing branches or generated files. Preserve the Next.js instructions in [AGENTS.md](../AGENTS.md). Local development uses Next.js App Router, React, TypeScript, Zod, Supabase and the OpenAI Responses API.

## Follow an explanation through the system

1. `src/lib/auth-client.ts` uses the browser session. The server validates bearer tokens with Supabase Auth in `supabase.server.ts`. Use the authenticated client and RLS for student reads. The service-role client belongs on the server with explicit ownership checks.
2. `POST /api/attempts` parses `explanationSchema`. `submission.ts` and `store.server.ts` reserve an idempotent attempt, read its snapshot, invoke the evaluator and complete or fail the reservation. A duplicate with identical input can return cached feedback. Changes under the same request key conflict. Retry reuses the attempt and revision creates a linked attempt.
3. `evaluator.server.ts` sends structured concept assessments through the existing provider and quota hooks. `OPENAI_MODEL` selects the model. The example configuration uses `gpt-4o-mini`. `/ai-test` uses the development-only `/api/evaluate` route. Production submissions use `/api/attempts`.
4. `evaluation-persistence.ts` records the model, rubric identifier, prompt hash and criterion results. The public response contains strengths, gaps, summary, follow-up question, match score and context flag. Fewer than 30 reference words trigger a local clarification. Insufficient or contradictory evidence yields `needsMoreContext=true` and a null score. Historical rows are retained.
5. `attempt-history.ts` retrieves owner-scoped data. `history-client.ts` maps `follow_up_question` to `followUpQuestion`. `EvaluationResult` is shared by Explain and History. The selected original's feedback stays visible above the revision editor.
6. The Home page now hosts daily quests. `POST /api/quests` gets or creates the authenticated student's day. `/account/live` reuses AccountPanel. Quest links open the existing explanation workspace with a topic and quest UUID. UUID history opens authenticated reads, retry and revision. Sample topics, notes, account and practice screens still have demo paths. Mock data does not populate real Supabase topics.

## Scoring decision

The historical design allocated 40% to conceptual accuracy, 30% to coverage, 20% to clarity and 10% to depth. Production uses `equal-weight-concepts-v1` in `src/lib/concept-scoring.ts`. Correct concepts earn 1, partial concepts 0.5 and missing or incorrect concepts 0. The application rounds 100 times earned credit divided by the number of concepts. Paraphrases can receive full credit. For example, one correct and one partial concept produce 75. The provider supplies assessments and feedback. The application computes the number. Week 3 refined question instructions and retained this score calculation.

The EXQ-19 [benchmark runner](EXQ-19-BENCHMARK-RUNNER.md) uses 15 labelled CS samples. The fixed-rubric pipeline is separate from the production submission path. Preserve [existing benchmark evidence](ai-benchmark/) and its original labels. Changes to the evaluation prompt change its recorded hash. Historical runs do not measure the new prompt.

## Local demonstration and Week 4 follow-up

The [persisted walkthrough](WEEK-3-MILESTONE.md#local-interactive-walkthrough-with-persisted-data) passed manual browser verification. Only allowlisted topics in local development use the rule-based offline evaluator. It can miss correct paraphrases. Improvements are deferred to Week 4. Keep the topic allowlist and disposable credentials outside Git. Start the app in a fresh shell so fixture credentials cannot override local Supabase settings.

## Verification for future sessions

- Use `npm.cmd ci` for a fresh checkout. Configure the variables named in `.env.example` locally. Keep secrets out of browser modules, console output and commits. CI uses synthetic credentials.
- Run `npm.cmd run test:unit` for Vitest or `npm.cmd test` for coverage. The quest database suite runs the migration chain in embedded PostgreSQL. Leave all live AI test flags disabled unless a paid run was requested.
- Run `npm.cmd run build`, then `npm.cmd run typecheck` and `npm.cmd run audit:client`. Next can change the generated route imports in `next-env.d.ts` between development and production. Avoid committing incidental changes.
- Run `npm.cmd run test:e2e` with Chromium installed and port 3100 free. The configured development server is required for the missing-notes playground test.
- `npm.cmd run test:db`, `npm.cmd run test:review` and `npm.cmd run test:env` regenerate tracked reports for EXQ-27, EXQ-31 and EXQ-82. Preserve original evidence when rerunning. For Docker-backed local Supabase, use `scripts/test-auth-profile.ps1` and repeat with `-TestFile tests/materials.local.test.ts`. The runner checks for a loopback URL and uses disposable users.
- The repository has no lint script. Week 3 used temporary Oxlint 1.97.0 with default rules over the source, tests, scripts, browser specs and root TypeScript and JavaScript configuration files. No dependency manifest changes were needed.
