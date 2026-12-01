# ExplainQuest

### Learn it. Explain it. Master it.

**Full Sail University Capstone · Pre-alpha · Active development**

[Development branch](https://github.com/Rodford/explainquest/tree/development) · [Sprint board](https://student-team-wabf4ab8.atlassian.net/jira/software/projects/EXQ/boards/2/backlog?epics=visible) · [Wireframe](https://www.figma.com/design/VWKEOiyYB63NUtq6vi3Wni?node-id=62-1782) · [Build and Test](https://github.com/Rodford/explainquest/actions)

> **Current snapshot:** November 29, 2026 — `development` commit `f60a1ae`, following the merge of PRs [#2](https://github.com/Rodford/explainquest/pull/2) and [#3](https://github.com/Rodford/explainquest/pull/3). This README describes the complete project, distinguishing implemented code from prototypes, draft database work, and future plans. It does not represent every Jira issue as complete.

## Contents

- [Introduction](#introduction)
- [Features](#features)
- [How it works](#how-it-works)
- [Technologies](#technologies)
- [Installation](#installation)
- [Development setup](#development-setup)
- [Testing and quality](#testing-and-quality)
- [Application pages](#application-pages)
- [API overview](#api-overview)
- [Database and security](#database-and-security)
- [Project structure](#project-structure)
- [Team workflow](#team-workflow)
- [Project status and roadmap](#project-status-and-roadmap)
- [Known limitations](#known-limitations)
- [Contributors](#contributors)
- [License](#license)
- [Support](#support)

## Introduction

ExplainQuest is a web-based study application built around learning by explaining. Students organize study material, describe a concept in their own words, receive AI feedback, and revise their explanation to address missing ideas.

The goal is to make understanding visible. Instead of only rereading notes, students practice explaining a topic and review a saved record of their attempts. Planned quests, progress tracking, and achievements support a consistent study routine.

The project is intended for introductory computing students, online and adult learners, and people studying technical topics independently. It is developed by the ExplainQuest capstone team at Full Sail University.

**AI feedback is advisory.** A match score is not a grade, proof of mastery, or a guarantee of correctness. Students should review the feedback against their course material.

## Features

### Status guide

| Label | Meaning |
| --- | --- |
| **Implemented** | Code is present in `development`. This does not imply every hosted or end-to-end acceptance check is complete. |
| **Prototype** | Interface or demonstration exists, but uses sample data or simulated behavior. |
| **Draft** | Proposed schema or integration code exists outside active migrations; team reconciliation and rollout remain. |
| **Planned** | Part of the intended product; not delivered as a complete feature in this snapshot. |

### Current implementation

| Area | Status | What exists / what remains |
| --- | --- | --- |
| Core database | **Implemented** | Six core tables, UUID keys, relationships, timestamps, ownership constraints, and row-level security. Historical hosted verification is documented. |
| Account API | **Implemented; integration pending** | Sign-up, sign-in, and recovery-request handlers. Full account screens, session integration, and recovery completion still need verification. |
| Study-material API | **Implemented; partial CRUD** | Create subjects/topics and upsert reference notes. Do not assume a complete general-purpose read/update/delete interface. |
| Subject/topic dashboard | **Prototype** | `/topics` displays sample subjects and topics with a new-topic dialog. Creation is simulated. |
| Markdown reference notes | **Prototype** | `/notes` supports editing and preview for a limited Markdown subset. Save feedback is local; persistence is not connected. |
| Explanation workspace | **Prototype** | `/explain` provides word/character counts, submission-state feedback, and a reference-note panel. Submission is simulated. |
| Request validation | **Implemented** | Zod contracts validate authentication, study material, explanations, feedback, and configuration. |
| Structured AI evaluation | **Implemented** | OpenAI Responses API evaluation with strengths, gaps, summary, follow-up question, score, and context flag. Connected to the protected backend submission flow. |
| Context checks | **Implemented; refinement pending** | Short/missing notes produce an unassessed result; the prompt handles conflicting notes. Evaluation quality and thresholds still need review. |
| Duplicate-submission protection | **Implemented** | Request-key reservation, database uniqueness, cached results/conflicts, and concurrency tests. |
| Retry and usage controls | **Implemented** | Saved-attempt retries, bounded provider retry behavior, usage accounting, and request limits. |
| Linked revisions | **Implemented backend** | A revision creates a separate attempt linked to the original instead of overwriting it. |
| Attempt history and comparison | **Implemented backend** | Paginated history, owner-scoped detail, text comparison, and conditional score comparison. Integrated student screens remain planned. |
| Review queue | **Implemented; correction pending** | Selects topics with low latest scores or five-day inactivity. Unassessed results still need distinct handling. |
| Error and notification UI | **Implemented components** | Route error boundary, 404 page, timed toast notifications, and a manually triggered crash-test page. Styling/integration limitations remain. |
| Automated checks | **Implemented** | Vitest, React Testing Library, PGlite, Playwright, environment checks, database scripts, and GitHub Actions. |
| Topic deletion and reward retention | **Draft integration** | Preview/delete routes and tests exist, but required quest/deletion SQL is in `supabase/drafts/`, not active migrations. |
| Gamification foundation | **Draft** | Candidate quest/progress/reward schemas, extensions, and test runners. Not a completed student rewards system. |

### Planned product features

| Milestone | Intended features | Current boundary |
| --- | --- | --- |
| **MVP** | Complete account → subject/topic → notes → explanation → AI feedback → revision → history/compare journey | Backend and frontend parts exist; the complete authenticated journey is not yet verified together. |
| **Alpha** | Daily quests, qualifying completion rules, one-time XP awards, levels, achievements, study streaks, progress dashboard, review experience | Draft database work and review-query support exist; rewards and progress are not complete user-facing features. |
| **Beta** | Voice recording and editable transcripts; reviewed PDF text import; friend challenges and invitation acceptance; recommended quests | Planned. No working voice/PDF/invitation workflow is delivered in this snapshot. |
| **Later exploration** | Dedicated mobile application and a read-only educator/mentor view | Beyond the current capstone implementation. |

Additional planned UX includes profile/timezone preferences, sign-out and account deletion, responsive navigation, empty/loading/error states, and a Study Hub/AI Coach experience for guided review. These are design goals rather than claims of implemented screens.

Quest rules are intended to award XP once per qualifying completion, preserve earned rewards when study material is deleted, and exclude failed or unassessed evaluations. Final thresholds and integration decisions remain team-owned.

## How it works

The intended student workflow is:

1. Create an account and choose a subject and topic.
2. Add reference notes for context.
3. Write an explanation in your own words and choose a supported difficulty.
4. Review strengths, gaps, a coverage score, and a follow-up question.
5. Submit a linked revision and compare it with the original.
6. Return through history, review recommendations, and future study quests.

For example, an explanation of a loop may describe its condition, body, and update while omitting when execution stops. The student adds that missing concept in a revision. The original explanation remains available for comparison. The wireframe’s illustrative `3/4 → 4/4` comparison is a design example, not a guaranteed evaluator output.

```mermaid
flowchart LR
    A[Student explanation] --> B[Validate request and authenticate]
    B --> C[Reserve saved attempt and request key]
    C --> D[Evaluate context and explanation]
    D --> E[Save structured feedback]
    E --> F[History and comparison API]
    E --> G[Linked revision]
    G --> C
    D --> H[Failure: keep saved attempt]
    H --> I[Retry same attempt]
    I --> D
```

## Technologies

| Technology | Role |
| --- | --- |
| Next.js 16, React 19, TypeScript 7 | App Router pages, React components, API routes, and shared types |
| Supabase PostgreSQL and Auth | Relational data, authentication, row-level security, and database functions |
| Supabase JavaScript client | Server-side authentication and database access |
| OpenAI Responses API and OpenAI SDK | Structured explanation evaluation; SDK-backed development playground and direct server integration |
| Zod | Request, response, and environment validation |
| Vitest and React Testing Library | Unit, route, component, and integration tests |
| PGlite | Embedded PostgreSQL tests without a hosted database |
| Playwright | Browser tests for the AI playground |
| GitHub Actions | Required **Build and Test** automation |
| CSS and a small Markdown renderer | Existing application styles and reference-note preview |
| Figma, Jira, GitHub | Design, planning, source control, and review |
| Docker | Separately prepared milestone package; Docker files are **not in this repository snapshot** |
| Vercel | Planned staging/hosting; no public application URL is documented yet |

Exact versions are recorded in [package.json](package.json) and [package-lock.json](package-lock.json). Tailwind-style utility classes appear in the new frontend, but Tailwind dependencies/configuration are not included yet. Do not assume those classes currently provide the intended layout.

## Installation

### For students and end users

ExplainQuest is intended to run in a modern browser. **There is no public application release yet.** The current source is for developers and technical reviewers; it is not ready for normal student onboarding.

The [Figma wireframe](https://www.figma.com/design/VWKEOiyYB63NUtq6vi3Wni?node-id=62-1782) previews the planned experience. It is a prototype, not the running application.

### Milestone Docker package

A separate Week 1 Docker package was prepared from `f60a1ae`, containing source, a Dockerfile, Compose configuration, and verification notes. It builds with synthetic settings and demonstrates local application startup and request rejection. It does **not** provide live registration, saved study data, or paid AI evaluation with those settings.

When using the complete package supplied by the team, start Docker Desktop with Linux containers, open a terminal in the extracted directory containing `compose.yaml`, and run:

```sh
docker compose up --build
```

Open `http://localhost:3108`. Stop with `Ctrl+C`, followed by `docker compose down`. These commands apply to the separate package; they will not work in this repository until its Docker files are reviewed and added.

## Development setup

### Prerequisites

- Git and npm.
- **Node.js 24.15.0 or later in the Node 24 line.** CI uses Node 24. Older Node 22 installations may not satisfy the current test dependencies.
- An approved Supabase development project for connected database/authentication work.
- An approved OpenAI API key and model for live evaluation. A ChatGPT subscription is not an API key.
- Docker Desktop only for container-based or local Supabase workflows.

### 1. Clone the integration branch

```sh
git clone --branch development https://github.com/Rodford/explainquest.git
cd explainquest
npm ci
```

Run commands from the directory containing `package.json`. For an existing checkout, save current changes before switching branches or merging team updates.

### 2. Create local configuration

Copy the template without committing your private values:

```powershell
# Windows PowerShell
Copy-Item .env.example .env.local
```

```sh
# macOS / Linux
cp .env.example .env.local
```

| Variable | Purpose | Exposure |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project API URL | Public configuration |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public client key using the repository’s existing variable name | Public configuration; access still requires appropriate policies |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged server database operations | Server only |
| `OPENAI_API_KEY` | OpenAI API access | Server only |
| `OPENAI_MODEL` | Approved Responses API model; template uses `gpt-4o-mini` | Server configuration |

All five settings are required by [the environment validator](src/lib/env-schema.mjs). Missing, empty, or malformed settings stop the build. Placeholders can satisfy shape validation but cannot establish real service connections.

Obtain secrets privately from the project maintainer. Never put server keys in frontend code, screenshots, issues, or committed files. Do not add `NEXT_PUBLIC_` to a private key.

### 3. Prepare the database

Confirm with the database maintainer whether your selected project already has the migrations. For a new Supabase project, apply these files in order through the team’s migration process or SQL editor:

| Migration | Purpose |
| --- | --- |
| `20261121003747_core_schema_exq27.sql` | Core tables, ownership rules, constraints, and profile trigger |
| `20261125205936_review_queue_exq31.sql` | Review queue and supporting index |
| `20261125210518_submission_idempotency_exq81.sql` | Attempt reservation and duplicate-submission coordination |
| `20261128170348_evaluation_retry_limits.sql` | Evaluation retries, usage limits, and coordination |

Files are in [supabase/migrations](supabase/migrations). They expect Supabase Auth and standard Supabase database roles. Do not replay them blindly against an initialized project.

**Do not apply every file in `supabase/drafts/`.** That directory includes candidate/alternative gamification schemas and dependent deletion work. Reconcile the schema and migration order with the team first. Existing profile/account creation does not mean email verification, recovery redirects, or browser sessions are fully configured.

### 4. Start development

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000), or the port printed in the terminal. See [application pages](#application-pages) for direct routes. Press `Ctrl+C` to stop.

### 5. Compile and serve a production build

```sh
npm run build
npm run typecheck
npm start
```

Build first so Next.js generates its route types. Run the tests below before opening a PR. A successful build does not validate real credentials or complete the hosted student workflow.

## Testing and quality

### Commands available in the repository

| Command | Purpose / prerequisite |
| --- | --- |
| `npm test` | Vitest suite with coverage |
| `npm run test:coverage` | Same coverage run |
| `npm run test:unit` | Vitest without coverage |
| `npm run typecheck` | TypeScript checks; generate Next.js types via development/build first if needed |
| `npm run check` | TypeScript followed by automated tests |
| `npm run test:db` | Local core SQL checks using PGlite |
| `npm run test:review` | Review-queue SQL scenarios and benchmark |
| `npm run test:env` | Missing-variable checks and synthetic production builds; replaces local build output |
| `npm run audit:client` | Inspect `.next/static` for server-key names and supplied secret values; requires a completed build and matching environment values |
| `npm run test:e2e` | Playwright browser suite; starts a development server on port 3100 |

Install the browser before running the browser suite:

```sh
npx playwright install chromium
npm run test:e2e
```

On constrained machines, a lower worker count can reduce test-loading contention:

```sh
npm run test:unit -- --maxWorkers=2
```

Rebuild with your intended settings after `test:env` before serving the application. Its synthetic credentials deliberately do not connect to services.

### Live AI and database tests

Live evaluation tests are opt-in with `RUN_LIVE_AI_TESTS=1`; CI sets it to `0`. They require the expected running development endpoint and valid API configuration and can consume API credits. They are not a substitute for a reviewed benchmark of educational accuracy.

Additional SQL checks include [test-core-hosted.sql](supabase/test-core-hosted.sql), [test-review-queue.sql](supabase/test-review-queue.sql), and [test-rls-exq28.sql](supabase/test-rls-exq28.sql). Inspect the target and test setup before running hosted SQL. The RLS PowerShell runner expects an already running local Supabase database with core migrations applied; its container name is configurable.

The draft gamification runners in `supabase/drafts/` exercise proposed schemas against a prepared local database. They do not prove those schemas are deployed or replace the active migration sequence.

### Evidence and limits

- The verified combined suite passed **152 tests**, with **20 live AI tests skipped**, in the Week 1 integration checks.
- The earlier PR #2 workflow passed **three Playwright tests**, its build, and TypeScript checks. Those browser tests cover the playground, not the full student journey.
- The core local database suite passed **14 checks**; historical hosted core verification recorded **18 checks**. Dated evidence is in [docs](docs).
- The Docker rebuild from `f60a1ae` passed production compilation and TypeScript; `/`, `/topics`, `/notes`, `/explain`, and `/crash-test` returned HTTP 200. Invalid/unsigned submissions returned 400/401; the production playground endpoint returned 404.
- Page-loading checks do not verify the crash-button/recovery interaction, responsive layout, persistence, or every frontend control.
- The complete authenticated staging walkthrough remains outstanding.

GitHub Actions runs **Build and Test** for PRs targeting `development` or `main`, using synthetic environment settings. Its steps install dependencies, run coverage tests, build, typecheck, and run Playwright. Workflow configuration is in [.github/workflows/ci.yml](.github/workflows/ci.yml).

## Application pages

| Route | Current behavior |
| --- | --- |
| `/` | Project development/status page |
| `/topics` | Sample subject/topic dashboard and simulated topic creation |
| `/notes` | Sample Markdown notes editor and local save indicator |
| `/explain` | First sample topic, word counter, notes panel, simulated submit |
| `/ai-test` | AI playground; its standalone evaluation endpoint works only in development |
| `/crash-test` | Loads normally; button sets state to trigger a render error for boundary demonstration |
| Unknown route | Custom 404 page |

## API overview

Protected endpoints use `Authorization: Bearer <Supabase access token>`. The server derives ownership from verified authentication rather than accepting a client-supplied user ID. This table describes handlers, not a finished browser integration.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/auth/sign-up` | Register with Supabase Auth |
| POST | `/api/auth/sign-in` | Authenticate with Supabase Auth |
| POST | `/api/auth/recover` | Request a recovery email; full recovery completion remains integration work |
| POST | `/api/materials/subjects` | Create an owned subject |
| POST | `/api/materials/topics` | Create an owned topic |
| POST | `/api/materials/reference-notes` | Upsert notes for an owned topic |
| POST | `/api/attempts` | Reserve, evaluate, and save an explanation |
| GET | `/api/attempts/history` | Read paginated history; optional `topicId`, `limit`, and `offset` |
| GET | `/api/attempts/{id}` | Read an owned attempt and feedback |
| POST | `/api/attempts/{id}/retry` | Retry feedback for the saved attempt |
| POST | `/api/attempts/{id}/revision` | Submit a separately saved linked revision |
| GET | `/api/attempts/{id}/compare?with={otherId}` | Compare owned attempts from the same topic |
| GET | `/api/review-queue` | Read the caller’s review candidates |
| GET / DELETE | `/api/topics/{id}` | Deletion preview/confirmed deletion; depends on draft SQL integration |
| POST | `/api/evaluate` | Standalone development playground; returns 404 outside development |

Example explanation payload (replace IDs with valid owned records; reuse the request key only for the same logical submission):

```json
{
  "topicId": "11111111-1111-4111-8111-111111111111",
  "requestKey": "22222222-2222-4222-8222-222222222222",
  "explanation": "A loop repeats its body while its condition is true. It ends when the condition becomes false.",
  "difficulty": "beginner",
  "priorAttemptId": null
}
```

Feedback fields include `strengths`, `gaps`, `matchScore`, `summary`, `followUpQuestion`, and `needsMoreContext`. Requests can return validation/authentication errors, ownership-safe not-found responses, request conflicts, rate limits, or temporary evaluation failures. Use [validation.ts](src/lib/validation.ts) and the route-specific schemas as the implementation contracts.

## Database and security

| Core table | Responsibility |
| --- | --- |
| `users` | Application profiles linked to `auth.users`; not a separate password store |
| `subjects` | Student-owned subject organization |
| `topics` | Student-owned topics within subjects |
| `reference_notes` | Optional notes associated with a topic |
| `attempts` | Saved explanations, snapshots, status, request keys, and prior-attempt links |
| `evaluations` | Structured feedback attached to attempts |

Later active migrations add coordination and usage records. Row-level policies and ownership-aware constraints protect study data. Privileged operations remain server-side. Explanation snapshots preserve the study context at submission time.

Retrying should reuse the saved attempt; revising should preserve the original and create a linked record. Comparison only produces a score delta when both results are completed, assessed, and use matching rubric versions.

Draft deletion rules are designed to remove a topic’s study records, cancel open quests, and retain earned rewards while clearing deleted references. Account deletion has different retention semantics. These draft rules still require integration and hosted acceptance testing.

## Project structure

```text
.github/workflows/ci.yml      Build and Test workflow
src/
  app/
    api/                     Auth, material, attempt, review and deletion handlers
    ai-test/                 Development evaluation playground
    topics/ notes/ explain/  Frontend prototypes
    crash-test/              Error-boundary demo
    error.tsx not-found.tsx   Error and missing-page views
    layout.tsx globals.css   Shared layout and existing styles
  components/
    topics/                  Topic cards and creation modal
    notes/                   Markdown editor
    explain/                 Explanation workspace
    toast/                   Notification provider
  lib/                       Contracts, evaluator, storage, retry and history logic
supabase/
  migrations/                Active ordered schema changes
  drafts/                    Candidate gamification/deletion schemas and tests
  config.jsonc               Committed Supabase configuration artifact
  test-*.sql                 SQL verification scripts
  run-rls-tests.ps1          Local container RLS runner
tests/                       Vitest unit/component/route/database tests
e2e/                         Playwright playground tests
scripts/                     Database, environment and client-bundle checks
docs/                        Handoff notes and dated verification evidence
public/                      Public asset placeholder
components/                  Legacy placeholder; active components are in src/components
.env.example                 Configuration template without private credentials
next.config.mjs              Next.js options and environment validation
package.json                 Dependencies and runnable commands
package-lock.json            Reproducible dependency resolution
```

Handoff documents describe the state when written. Some refer to earlier local packages or UI that is not in the current branch; use the repository code and dates when reconciling them. The Supabase configuration artifact alone is not evidence that local Supabase is initialized.

## Team workflow

1. Update from `development` and create a focused feature/fix branch.
2. Link the work to a Jira issue with one owner and measurable completion criteria.
3. Implement the change and test its behavior, including relevant failure paths.
4. Open a PR into `development` and describe remaining limitations.
5. Obtain review and a passing **Build and Test** check before merging.
6. Validate integrated workflows before promoting a release to `main`.

The configured development protection requires an approving review and an up-to-date branch with the required check passing, including for administrators. Avoid bypassing failures or presenting simulated controls as completed integrations.

## Project status and roadmap

**Pre-alpha: backend foundation and frontend prototypes are integrated; the complete student application is not released.**

- [x] Core relational database and ownership foundation
- [x] Backend validation, request-key coordination, retries, and history APIs
- [x] Structured evaluator integration and development playground
- [x] Automated test and PR build workflow
- [x] Initial frontend components and error-demo route merged
- [ ] Connect account screens, browser sessions, topics, notes, and explanation controls
- [ ] Align UI/backend validation and complete responsive styling/navigation
- [ ] Verify the full authenticated journey on staging
- [ ] Correct unassessed-score handling in the review queue
- [ ] Reconcile and deploy the approved quest/reward/deletion schema
- [ ] Deliver quests, XP, achievements, streaks, and progress views
- [ ] Add profile preferences and complete user-management flows
- [ ] Add voice, PDF import, invitations, and recommended quests
- [ ] Finalize licensing, deployment documentation, and a public release

Next sprint planning focuses on database, backend integration, and user management. Specific ownership, delivery dates, and completion criteria must be agreed in Jira; this roadmap is not a promise that every item belongs to the next sprint.

## Known limitations

- Frontend topic creation and notes saving do not persist data. Explanation submission uses a delay, displays success, and clears the text without sending it to the backend.
- Topic cards do not yet carry a selected topic through the notes/explanation journey. The workspace uses sample data.
- Tailwind utility classes lack their required setup in this snapshot, affecting intended responsive layout and styling.
- The frontend enforces a 20–1,000-word explanation range, while the backend uses character-based validation. These contracts need alignment.
- Reference notes shorter than 30 words are automatically considered insufficient. The usefulness of that threshold needs team review.
- Unassessed evaluations currently use score zero, and the review queue does not distinguish them from low assessed scores.
- The development playground is not the protected student workflow. Production `/api/evaluate` intentionally returns 404.
- Password recovery request handling does not constitute a complete tested reset-password experience.
- Draft quest/deletion functions are not installed by the active migration set; related routes cannot be assumed ready on every environment.
- A full staging walkthrough, educational evaluation benchmark, accessibility review, and end-to-end responsive verification remain outstanding.

## Contributors

| Team member | Responsibility / contribution area |
| --- | --- |
| **Rodney Ford** | Database, user management, additional backend/API implementation, integration review, and documentation; repository owner |
| **Aric Sydow** | AI/learning systems, structured evaluation, automated testing/CI, and security/gamification test work |
| **Dustin Curnutt** | Frontend/UI, topic dashboard, notes/explanation components, error boundaries, and toasts |
| **Robert “Bob” Dresner** | Team member originally assigned backend/API responsibilities; the table records team ownership rather than claiming particular merged commits |

**Maintained by:** the ExplainQuest capstone team, with Rodney Ford coordinating this repository. Use Git history and PRs for the authorship of individual changes.

**Acknowledgment:** Patrick Kelly provides course instruction and project feedback.

## License

**License pending team approval.** The team has not confirmed an open-source license or added a `LICENSE` file.

The current package metadata declares `ISC`; this conflicts with the pending team decision and needs reconciliation. Do not treat that metadata as confirmation of an agreed licensing choice. Once approved, update the package metadata, lockfile, this section, and the repository’s license file consistently.

## Support

- Report team tasks and defects in [Jira](https://student-team-wabf4ab8.atlassian.net/jira/software/projects/EXQ/boards/2/backlog?epics=visible).
- Review implementation and integration work in [GitHub pull requests](https://github.com/Rodford/explainquest/pulls).
- Consult [technical handoffs and evidence](docs) before changing shared contracts or database behavior.
- Include steps to reproduce, expected/actual results, relevant environment details, and sanitized screenshots in bug reports. Never include private keys or other students’ records.

---

*ExplainQuest is a student capstone under active development. Feature status, evidence, and setup instructions should be updated as the team merges and verifies new work.*
