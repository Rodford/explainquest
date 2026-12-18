# ExplainQuest

### Learn it. Explain it. Master it.

**Full Sail University Capstone | Active Development | Pre-Alpha**

![Version](https://img.shields.io/badge/version-0.1.0-blue)
![Status](https://img.shields.io/badge/status-active_development-green)
![Next.js](https://img.shields.io/badge/Next.js-16-black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-blue)
![React](https://img.shields.io/badge/React-19-61DAFB)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-green)
![License](https://img.shields.io/badge/license-MIT-yellow)

[Development Branch](https://github.com/Rodford/explainquest/tree/development) |
[Jira Sprint Board](https://student-team-wabf4ab8.atlassian.net/jira/software/projects/EXQ/boards/2/backlog?epics=visible) |
[Figma Wireframe](https://www.figma.com/design/VWKEOiyYB63NUtq6vi3Wni?node-id=62-1782) |
[Build and Test](https://github.com/Rodford/explainquest/actions)

> **Project snapshot:** December 17, 2026 — development commit `d9ecf216`.
> This README describes merged implementation, pending pull requests, documented
> verification, development previews, prototypes, and planned functionality.
> Features are identified according to their actual implementation status.

---

## Table of Contents

- [Introduction](#introduction)
- [Project Goals](#project-goals)
- [Features](#features)
- [How ExplainQuest Works](#how-explainquest-works)
- [AI Evaluation and Scoring](#ai-evaluation-and-scoring)
- [Daily Quests and Gamification](#daily-quests-and-gamification)
- [Instructor and Classroom System](#instructor-and-classroom-system)
- [Technologies](#technologies)
- [System Architecture](#system-architecture)
- [Installation](#installation)
- [Environment Configuration](#environment-configuration)
- [Database Setup](#database-setup)
- [Application Pages](#application-pages)
- [API Overview](#api-overview)
- [Database and Security](#database-and-security)
- [Testing and Quality Assurance](#testing-and-quality-assurance)
- [Deployment](#deployment)
- [Project Structure](#project-structure)
- [Development Workflow](#development-workflow)
- [Pending Pull Requests](#pending-pull-requests)
- [Project Status and Roadmap](#project-status-and-roadmap)
- [Known Limitations](#known-limitations)
- [Development Team](#development-team)
- [License](#license)
- [Support](#support)
- [Acknowledgments](#acknowledgments)

---

## Introduction

ExplainQuest is an AI-assisted educational web application designed to help
students strengthen their understanding of academic concepts through
active learning, self-explanation, structured feedback, revision, and
gamified study activities.

Traditional studying frequently relies on passive methods such as rereading
notes or memorizing information. ExplainQuest encourages students to
demonstrate their understanding by explaining concepts in their own words.

The application evaluates student explanations against saved reference
material, identifies strengths and knowledge gaps, and provides actionable
feedback that encourages continued learning.

Students can organize their study materials, practice explanations, review
previous attempts, and participate in daily quests designed to support
consistent study habits.

ExplainQuest is being developed as a Computer Science capstone project
at Full Sail University.

AI-generated feedback is intended to support learning. Coverage scores are
advisory and should not be interpreted as official academic grades,
certifications, or guarantees of subject mastery.

---

## Project Goals

- Encourage active learning through self-explanation.
- Help students identify gaps in conceptual understanding.
- Provide constructive and actionable AI-generated feedback.
- Preserve student progress through persistent study records.
- Support revision and comparison of previous explanations.
- Encourage consistent study habits through daily quests.
- Provide meaningful progression through XP and leveling.
- Protect student information through authenticated,
  ownership-restricted access.
- Develop instructor-supported learning and classroom features.
- Create an accessible and maintainable educational platform.

---

## Features

### Implementation Status

| Status | Meaning |
| --- | --- |
| Implemented | Functionality exists in the merged development branch. |
| Integrated | Functionality is connected to supported application workflows. |
| Verified | Documented tests or walkthroughs have passed within a defined scope. |
| Prototype | Functionality is demonstrated using sample or simulated data. |
| Pending Merge | Implementation exists in an open pull request. |
| Planned | Functionality is intended for future development. |

### Student Account Management

- Student registration and authentication.
- Secure sign-in and sign-out.
- Password recovery request handling.
- Supabase Auth integration.
- Persistent student profiles.
- Authenticated browser session support.
- Verified backend identity.
- Protected API requests.
- Ownership-based access to student records.
- Account and authentication error states.

The application provides a live student account screen at `/account/live`.
The standard `/account` route remains available as a demonstration of
authentication states using mock responses.

Password reset completion and hosted email confirmation require
additional end-to-end verification.

### Subject and Topic Management

- Create and manage subjects.
- Organize topics within subjects.
- Rename subjects and topics.
- Move topics between owned subjects.
- Delete subjects and topics.
- Ownership-restricted database operations.
- Input validation.
- Confirmation and error handling for destructive operations.

Subject and topic management APIs and frontend components are implemented.
The standalone `/topics` demonstration page currently uses mock material
data. Complete live navigation and self-service material management remain
integration work.

### Reference Notes

- Create reference notes associated with individual topics.
- Edit and preview study material.
- Save reference notes through the backend.
- Validate reference note content.
- Preserve reference snapshots for submitted explanations.
- Protect historical attempts from changes to current notes.

The reference note contract supports up to 50,000 characters.

### PDF Import

- Authenticated PDF upload endpoint.
- Server-side extraction of readable PDF text.
- Support for single-page and multipage documents.
- Editable extracted-text preview components.
- Validation of file type and size.
- Handling of malformed and empty PDF files.
- Handling of PDFs without extractable text.
- Explicit user review before extracted content is saved.

The application-level PDF upload limit is 10 MB. Hosting platforms may
enforce additional request-size restrictions.

Image-only PDFs are not currently supported through optical character
recognition (OCR).

The extraction service and API are implemented. The standalone `/import`
page remains a simulated demonstration, and the complete authenticated
PDF import-to-notes workflow requires additional verification.

### Explanation Workspace

- Topic-specific explanation interface.
- Reference notes display.
- Character and word count feedback.
- Explanation validation.
- Difficulty selection.
- Structured submission handling.
- Loading and evaluation states.
- Duplicate-submission protection.
- Evaluation failure recovery.

The application supports real authenticated explanation submissions
through the daily quest workflow.

Sample explanation screens remain available for demonstrating successful
feedback, insufficient context, authorization failures, duplicate
submissions, and evaluation failures without making paid AI requests.

### AI-Powered Feedback

The evaluation system provides:

- Identified strengths.
- Missing or misunderstood concepts.
- Explanation summaries.
- Concept coverage scores.
- Follow-up questions.
- Insufficient-context notifications.
- Recommendations for continued study.

The evaluation system uses saved reference notes rather than relying
exclusively on general model knowledge.

### Attempt History and Revisions

- Save completed and failed explanation attempts.
- Retrieve previous student attempts.
- Display saved explanations and feedback.
- Retry failed evaluations.
- Create linked explanation revisions.
- Compare eligible attempts.
- Preserve the original explanation and reference snapshot.
- Preserve submitted follow-up questions.
- Protect historical records from unauthorized modification.

Authenticated history is available for real topic UUIDs.
Sample history, retry, and revision pages are also available for
demonstration purposes.

### Review Queue

- Identify topics with low assessed coverage scores.
- Identify topics requiring review due to inactivity.
- Provide topic-specific practice navigation.
- Distinguish unassessed results from valid numerical scores.

The review queue backend and frontend component are implemented.
The standalone `/review` page currently demonstrates the interface
using mock responses.

### Daily Quests and Progression

- Receive up to three eligible daily study quests.
- Practice topics already owned by the student.
- Persist daily assignments.
- Earn XP for qualifying completed quests.
- Track current level and total XP.
- Display progress toward the next level.
- Animate XP gains and level transitions.
- Preserve progress after refreshing the application.
- Prevent duplicate quest rewards.
- Support timezone-aware daily assignments.

The authenticated daily quest workflow is integrated with the
application Home page.

### Targeted Practice

Week 4 introduces backend support for focused practice based on
unresolved concepts in a previous explanation.

Implemented server-side capabilities include:

- Full-topic and gap-focused practice contracts.
- Selection of unresolved criteria from a saved evaluation.
- Focused concept evaluation.
- Independent persistence of focused attempts.
- Protection of original full-topic scores.
- Request idempotency and quota accounting.
- Deterministic study guidance.
- Ownership-restricted retrieval.
- Validation of selected concept scope.

The Week 4 backend files are merged into development.

The focused practice storage migration, hosted rollout, application
routes, history integration, and student-facing workflow require
additional coordination and verification.

An offline targeted practice prototype is available in:

[EXQ-134 Practice Demo](docs/EXQ-134-PRACTICE-DEMO.html)

### Accessibility and User Experience

- Shared feedback components.
- Loading, empty, error, and success states.
- Responsive interface development.
- Accessible progress indicators.
- Text and icon cues for evaluation states.
- Reduced-motion support for XP animations.
- Explanation and feedback contrast verification.
- Error boundaries.
- Toast notifications.
- Custom not-found pages.

The EXQ-127 accessibility audit verified relevant contrast ratios and
added non-color indicators to explanation and feedback states.

This represents a targeted accessibility improvement rather than
certification of the entire application's accessibility.

---

## How ExplainQuest Works

The intended student workflow is:

1. Register or sign in to an account.
2. Create a subject.
3. Add topics within the subject.
4. Enter or import reference notes.
5. Select a topic to study.
6. Explain the concept in their own words.
7. Receive structured AI-generated feedback.
8. Review strengths and knowledge gaps.
9. Revise the explanation or practice selected concepts.
10. Review progress and complete daily quests.

Some steps currently use demonstration components while their
authenticated application integration continues.

### Application Workflow

```mermaid
flowchart TD
    A[Student Account] --> B[Subjects and Topics]
    B --> C[Reference Notes]
    C --> D[Explanation]
    D --> E[Authenticate and Validate]
    E --> F[Reserve Attempt]
    F --> G[Evaluate Explanation]
    G --> H[Save Feedback]
    H --> I[Review Attempt History]
    I --> J[Revise Explanation]
    I --> K[Focused Practice - Backend]
    H --> L[Check Quest Eligibility]
    L --> M[Award XP if Qualified]
    J --> E
```

---

## AI Evaluation and Scoring

ExplainQuest integrates the OpenAI Responses API to generate
structured educational evaluations.

The application validates evaluation responses before returning
or persisting feedback.

### Concept-Based Scoring

The production evaluation path uses the
`equal-weight-concepts-v1` scoring method.

| Concept Assessment | Credit |
| --- | ---: |
| Correct | 1.0 |
| Partially correct | 0.5 |
| Missing | 0.0 |
| Incorrect | 0.0 |

The application calculates the percentage using:

```text
Coverage Score = round(
    Earned Concept Credit / Total Assessed Concepts × 100
)
```

For example, an explanation covering four concepts might contain
two correctly explained concepts, one partially explained concept,
and one missing concept.

```text
(1 + 1 + 0.5 + 0) / 4 × 100 = 62.5%

Rounded coverage score: 63%
```

Scores represent assessed concept coverage rather than official
academic grades.

### Insufficient Context

If saved reference notes are insufficient or contradictory, the
evaluation may request additional context.

An insufficient-context evaluation returns:

```text
needsMoreContext = true
matchScore = null
```

A null score is distinct from a valid score of zero.

The database supports nullable evaluation scores and enforces
consistency between the score and context flag for new records.

Historical records are preserved rather than silently rewritten.

### Evaluation Persistence

Stored evaluation evidence includes:

- Concept assessment results.
- Rubric version.
- Prompt version or fingerprint.
- Model identifier.
- Strengths and knowledge gaps.
- Evaluation summary.
- Follow-up question.
- Coverage score.
- Context status.

### Fixed-Rubric Research

The repository includes a fixed-rubric evaluation pipeline,
rubric persistence support, benchmark fixtures, benchmark scoring,
and offline consistency tests.

These implementations support EXQ-19 evaluation research and
future improvements to grading consistency.

The fixed-rubric pipeline remains separate from the default
single-call production evaluation path.

Recorded benchmark results apply to their respective model,
prompt, fixture, and configuration versions.

### Full-Topic vs. Focused Evaluation

| Practice Mode | Assessment Scope |
| --- | --- |
| Full-topic | All assessed concepts associated with the explanation. |
| Gap-focused | Selected unresolved concepts from a previous evaluation. |

A focused practice score of 100% means the selected concepts were
answered correctly. It does not replace the original full-topic
score or establish mastery of the entire subject.

Focused practice results are stored separately so they do not
incorrectly affect existing full-topic history, review queue,
revision comparison, or quest reward calculations.

Reference:

- [EXQ-129 Practice Modes](docs/EXQ-129-PRACTICE-MODES.md)
- [EXQ-130 Targeted Evaluation](docs/EXQ-130-TARGETED-EVALUATION.md)
- [EXQ-131 Practice Persistence](docs/EXQ-131-PRACTICE-PERSISTENCE.md)
- [EXQ-132 Study Guidance](docs/EXQ-132-STUDY-GUIDANCE.md)
- [EXQ-133 Verification](docs/EXQ-133-TARGETED-PRACTICE-VERIFICATION.md)

---

## Daily Quests and Gamification

ExplainQuest encourages consistent study through daily quests.

### Quest Rules

- A student may receive up to three daily quests.
- Quests are selected from eligible owned topics.
- Daily assignments are persisted.
- Repeated requests reuse the existing daily assignment batch.
- Assignments use the student's supported profile timezone.
- UTC is used when a valid timezone is unavailable.
- Completed quests do not repeatedly award XP.

### XP and Leveling

| Action | Reward |
| --- | ---: |
| Complete an eligible quest with a score of at least 70 | 50 XP |
| Repeat an already rewarded quest completion | 0 additional XP |
| Complete an unsuccessful or unassessed evaluation | 0 XP |
| Complete a revision without an eligible quest association | 0 quest XP |

The current level calculation is:

```text
Level = 1 + floor(Total XP / 100)
```

| Total XP | Level |
| ---: | ---: |
| 0 | 1 |
| 50 | 1 |
| 100 | 2 |
| 150 | 2 |
| 200 | 3 |

### Progression Interface

The Home and quest interfaces display:

- Current level.
- Total accumulated XP.
- Progress toward the next level.
- Current daily assignments.
- Completed quest indicators.
- Links to practice and attempt history.

The EXQ-35 implementation adds animated XP gains and level
transitions while respecting reduced-motion preferences.

Animation is based on confirmed progress updates rather than
optimistically awarding XP before the backend confirms completion.

### Reward Protection

Quest completion and XP rewards are protected through database
transactions, ownership checks, unique constraints, and
server-controlled completion functions.

Deleting a topic can cancel open quests and detach completed
quests while preserving qualifying earned rewards.

Achievements, streaks, and additional adaptive quest functionality
remain future development areas.

---

## Instructor and Classroom System

Week 4 introduces foundations for instructor-supported learning.

### Implemented Instructor Foundations

- Administrator-controlled instructor grants.
- Verified instructor identity.
- Instructor-only backend authorization.
- Restricted instructor grant visibility.
- Grant revocation.

Students cannot assign themselves instructor permissions.

The backend checks current instructor authorization instead of
trusting client-provided role information.

The EXQ-117 contract defines instructor, class, enrollment, and
reference material authority.

The EXQ-118 migration and authorization helper are merged into
development. Hosted rollout and browser integration remain
separate verification activities.

### Pending Classroom Implementation

[Pull Request #33 — EXQ-119 through EXQ-122](https://github.com/Rodford/explainquest/pull/33)
introduces:

- Instructor-owned classes.
- Class membership records.
- Student enrollment and removal.
- Shared class reference materials.
- Instructor-controlled reading creation and editing.
- Read-only access for enrolled students.
- Ownership and enrollment authorization.
- Protection against cross-class material modification.
- Access revocation following enrollment removal.

This pull request adds two database migrations, server-side class
management operations, and automated storage and service tests.

The pull request documents 494 passing local tests, successful
TypeScript verification, and a successful production build.

As of this README snapshot, PR #33 remains open.
Its database migrations have not been confirmed as deployed.

Instructor-facing API routes, classroom screens, and complete
authenticated classroom workflows remain planned integration tasks.

---

## Technologies

| Technology | Purpose |
| --- | --- |
| Next.js 16 | Full-stack application framework |
| React 19 | User interface and reusable components |
| TypeScript | Type-safe application development |
| CSS | Application styling and responsive layouts |
| Supabase | Database and authentication services |
| PostgreSQL | Relational database |
| Supabase Auth | Account authentication and identity |
| OpenAI Responses API | Structured AI evaluation |
| OpenAI SDK | AI service integration |
| Zod | Request, response, and configuration validation |
| pdf-parse 2.4.5 | Server-side PDF text extraction |
| Vitest | Automated unit and integration testing |
| React Testing Library | Component testing |
| PGlite | Embedded PostgreSQL testing |
| Playwright | Browser and end-to-end testing |
| GitHub Actions | Continuous integration |
| Vercel | Development previews and application hosting |
| Docker | Local Supabase development |
| Figma | Interface and experience design |
| Jira | Agile project management |

Exact dependency versions are maintained in
[package.json](package.json) and
[package-lock.json](package-lock.json).

---

## System Architecture

ExplainQuest uses a full-stack web architecture based on the
Next.js App Router.

```mermaid
flowchart TD
    A[Browser and React Components]
    A --> B[Next.js Route Handlers]
    B --> C[Authentication and Validation]
    C --> D[Application Services]
    D --> E[Supabase PostgreSQL]
    D --> F[OpenAI Responses API]
    D --> G[PDF Extraction]
    E --> H[Row-Level Security]
    E --> I[Student Study Records]
    E --> J[Quest and XP Records]
    E --> K[Instructor Permissions]
```

### Frontend

Responsible for:

- Account interfaces.
- Study material organization.
- Explanation submission.
- Feedback presentation.
- Attempt history.
- Revision interfaces.
- Quest progression.
- Application navigation.
- User-facing error handling.

### Backend

Responsible for:

- Authentication.
- Input validation.
- Ownership verification.
- Student material operations.
- AI evaluation orchestration.
- Attempt persistence.
- Retry and usage controls.
- Quest assignment and reward processing.
- Instructor authorization.
- Focused practice services.
- PDF extraction.

### Database

Responsible for:

- Relational data integrity.
- Persistent study records.
- Ownership restrictions.
- Row-level security.
- Evaluation snapshots.
- Transactional reward processing.
- Instructor access grants.

---

## Installation

### System Requirements

- Git.
- Node.js 24.
- npm.
- A modern web browser.
- An approved Supabase development project for live integration.
- An approved OpenAI API key for live AI evaluations.
- Docker Desktop when using local Supabase.

### 1. Clone the Development Branch

```bash
git clone --branch development https://github.com/Rodford/explainquest.git
cd explainquest
```

### 2. Install Dependencies

```bash
npm ci
```

Using `npm ci` installs dependencies according to the committed
lockfile.

### 3. Configure Environment Variables

Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

macOS or Linux:

```bash
cp .env.example .env.local
```

Enter the appropriate project configuration before starting
the application.

### 4. Start the Development Server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

### 5. Build the Application

```bash
npm run build
```

### 6. Start the Production Build

```bash
npm start
```

### 7. Run TypeScript Verification

```bash
npm run typecheck
```

Run the production build or development server first when generated
Next.js route types are required.

---

## Environment Configuration

ExplainQuest requires service configuration for connected
application functionality.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase client key |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged server-side database access |
| `OPENAI_API_KEY` | OpenAI API access |
| `OPENAI_MODEL` | Configured evaluation model |

Example `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_public_key
SUPABASE_SERVICE_ROLE_KEY=your_server_only_key
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-4o-mini
```

Replace example values with approved project credentials.

Never commit real credentials or include private keys in screenshots,
issue reports, frontend source code, or public documentation.

Server credentials must never use the `NEXT_PUBLIC_` prefix.

A ChatGPT subscription does not include unlimited OpenAI API usage.
Live evaluations may incur API costs.

Mock evaluations and offline tests should be used for routine
development and automated testing.

---

## Database Setup

ExplainQuest uses Supabase PostgreSQL and version-controlled
SQL migrations.

The active migrations are stored in:

```text
supabase/migrations/
```

### Merged Migration History

| Migration | Purpose |
| --- | --- |
| `20261121003747_core_schema_exq27.sql` | Core application schema |
| `20261125205936_review_queue_exq31.sql` | Review queue |
| `20261125210518_submission_idempotency_exq81.sql` | Duplicate-submission protection |
| `20261128170348_evaluation_retry_limits.sql` | Retry and usage controls |
| `20261203042347_exq22_protect_attempt_snapshots.sql` | Immutable attempt snapshots |
| `20261212000000_exq101_protect_revision_history.sql` | Revision and history protection |
| `20261213065532_exq102_nullable_match_scores.sql` | Nullable coverage scores |
| `20261213065613_exq103_rubric_persistence.sql` | Rubric and evaluation metadata |
| `20261213120000_exq113_quest_foundation.sql` | Quest and reward foundations |
| `20261213120100_exq113_daily_quests.sql` | Daily quest assignments |
| `20261213120200_exq114_quest_rewards.sql` | Transactional quest rewards |
| `20261216161130_exq118_instructor_grants.sql` | Trusted instructor authorization |
| `20261217170000_exq131_focused_attempts.sql` | Focused practice persistence |

### Pending Migrations — Pull Request #33

| Migration | Purpose |
| --- | --- |
| `20261216204606_exq119_classes_and_memberships.sql` | Instructor classes and enrollment |
| `20261216204608_exq120_class_materials.sql` | Shared reference materials |

The pending migrations are not part of the merged development
migration history at the time of this snapshot.

### Hosted Migration Status

The December 14 hosted rollout documented the successful application
of the first eleven merged migrations to the approved development
database.

Hosted verification included:

- Stable daily quest assignments.
- Ownership isolation.
- Direct client reward-write restrictions.
- One-time XP awards.
- Topic deletion reward retention.
- Nullable evaluation scores.
- Row-level security on new tables.

The instructor grant and focused practice migrations require
separate rollout confirmation.

Before applying migrations:

1. Confirm the target Supabase project.
2. Review the recorded migration history.
3. Verify pending migration dependencies and ordering.
4. Coordinate with the database maintainer.
5. Apply only approved pending migrations.
6. Verify the resulting schema and security policies.

Do not blindly replay SQL from `supabase/drafts/`.
Earlier quest and deletion drafts are incorporated into the
committed Week 3 migrations.

Review pending migration ordering before applying the classroom
migrations alongside later Week 4 work.

Reference:

[Hosted Rollout Review](docs/ROLLOUT-REVIEW.md)

---

## Application Pages

| Route | Current Functionality |
| --- | --- |
| `/` | Home, daily quests, and live progression |
| `/account` | Demonstration account and authentication states |
| `/account/live` | Live student authentication |
| `/topics` | Subject and topic management demonstration |
| `/notes` | Reference note editor demonstration |
| `/import` | PDF import and preview demonstration |
| `/explain` | Explanation workspace with demonstration and authenticated quest modes |
| `/history` | Attempt history with authenticated UUID mode and sample mode |
| `/retry` | Evaluation recovery demonstration |
| `/revise` | Linked revision demonstration |
| `/review` | Review queue demonstration |
| `/ai-test` | Development-only AI testing playground |
| `/crash-test` | Error boundary demonstration |
| Unknown routes | Custom not-found page |

The application deliberately retains demonstration routes to
support development, testing, and presentations without requiring
live AI requests or hosted student accounts.

---

## API Overview

ExplainQuest uses Next.js Route Handlers for backend functionality.

Protected API requests use:

```http
Authorization: Bearer <Supabase access token>
```

The backend derives the authenticated user from the verified
session instead of accepting an arbitrary user ID from the client.

### Authentication

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/auth/sign-up` | Register a student |
| POST | `/api/auth/sign-in` | Authenticate a student |
| POST | `/api/auth/recover` | Request password recovery |

### Subjects and Topics

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/subjects` | List owned subjects |
| POST | `/api/subjects` | Create a subject |
| GET | `/api/subjects/{id}` | Retrieve an owned subject |
| PATCH | `/api/subjects/{id}` | Update an owned subject |
| DELETE | `/api/subjects/{id}` | Delete an owned subject |
| GET | `/api/topics?subjectId={id}` | List topics within an owned subject |
| POST | `/api/topics` | Create a topic |
| GET | `/api/topics/{id}` | Preview topic deletion |
| PATCH | `/api/topics/{id}` | Rename or move a topic |
| DELETE | `/api/topics/{id}` | Perform confirmed topic deletion |

### Study Materials

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/materials/subjects` | Create a subject |
| POST | `/api/materials/topics` | Create a topic |
| POST | `/api/materials/reference-notes` | Save reference notes |
| POST | `/api/materials/pdf` | Extract readable PDF text |

### Explanation Attempts

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/attempts` | Submit an explanation |
| GET | `/api/attempts/history` | Retrieve attempt history |
| GET | `/api/attempts/{id}` | Retrieve attempt details |
| POST | `/api/attempts/{id}/retry` | Retry a failed evaluation |
| POST | `/api/attempts/{id}/revision` | Create a linked revision |
| GET | `/api/attempts/{id}/compare?with={id}` | Compare attempts |

### Quests and Review

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/quests` | Retrieve or generate daily assignments |
| POST | `/api/quests?quest={id}` | Retrieve an eligible quest and practice context |
| GET | `/api/review-queue` | Retrieve recommended review topics |

### Development Tools

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/evaluate` | Standalone development evaluation |

The standalone evaluation endpoint is intentionally unavailable
in production.

### Proposed Instructor Endpoints

The following endpoint contracts are planned for classroom integration.
They should not be treated as currently available HTTP routes.

| Method | Proposed Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/classes` | List accessible classes |
| POST | `/api/classes` | Create an instructor-owned class |
| PUT | `/api/classes/{classId}/members/{studentId}` | Enroll a student |
| DELETE | `/api/classes/{classId}/members/{studentId}` | Remove enrollment |
| GET | `/api/classes/{classId}/materials` | Retrieve accessible readings |
| POST | `/api/classes/{classId}/materials` | Create a class reading |
| PATCH | `/api/classes/{classId}/materials/{id}` | Edit a class reading |

Focused practice server functionality is implemented separately
from the existing full-topic HTTP API.

Its public application routes remain an integration task.

### Example Explanation Submission

```json
{
  "topicId": "11111111-1111-4111-8111-111111111111",
  "requestKey": "22222222-2222-4222-8222-222222222222",
  "explanation": "A loop repeats while its condition is true.",
  "difficulty": "beginner",
  "priorAttemptId": null
}
```

The optional `questId` field associates a new eligible attempt with
a daily quest.

Use real owned identifiers when submitting requests.

Reuse a request key only when replaying the same logical submission.

---

## Database and Security

### Core Database Tables

| Table | Responsibility |
| --- | --- |
| `users` | Application user profiles |
| `subjects` | Student-owned subjects |
| `topics` | Individual study topics |
| `reference_notes` | Topic reference material |
| `attempts` | Submitted explanations and preserved snapshots |
| `evaluations` | Structured evaluation feedback |
| `evaluation_limits` | Configured evaluation limits |
| `evaluation_usage` | Evaluation usage tracking |
| `evaluation_retries` | Retry coordination |
| `evaluation_rubrics` | Persisted reusable rubrics |
| `quests` | Daily quest assignments |
| `xp_events` | Individual XP reward records |
| `user_progress` | Accumulated learning progression |
| `achievements` | Achievement storage foundation |
| `instructor_grants` | Trusted instructor authorization |
| `focused_attempts` | Separate focused practice records |

Class, membership, and class material storage are introduced
by the pending classroom pull request.

### Security Practices

The application incorporates:

- Supabase Auth.
- Verified bearer-token authentication.
- PostgreSQL Row-Level Security (RLS).
- Explicit record ownership checks.
- UUID-based relational identifiers.
- Foreign key constraints.
- Strict input validation.
- Restricted service-role access.
- Server-only credential management.
- Protected database functions.
- Immutable historical submissions.
- Idempotent evaluation processing.
- Transactional quest reward processing.
- Administrator-controlled instructor permissions.

Browser clients cannot assign themselves instructor roles or
directly modify protected XP reward records.

Privileged database operations must derive identity from verified
authentication and apply appropriate ownership restrictions.

### Evaluation Usage Controls

The documented default evaluation limits are:

- Five dispatches per rolling minute per student.
- Fifty dispatches per UTC calendar day per student.

Limits are database-configurable and should not be treated
as permanent frontend constants.

Cached evaluation results do not trigger another provider call.

Provider retry behavior is bounded to prevent uncontrolled
redispatches and unnecessary API costs.

---

## Testing and Quality Assurance

ExplainQuest includes automated testing across frontend,
backend, database, and browser workflows.

### Available Test Commands

| Command | Purpose |
| --- | --- |
| `npm test` | Run automated tests with coverage |
| `npm run test:coverage` | Run coverage verification |
| `npm run test:unit` | Run Vitest without coverage |
| `npm run test:e2e` | Run Playwright browser tests |
| `npm run test:db` | Verify core database functionality |
| `npm run test:review` | Verify review queue functionality |
| `npm run test:env` | Verify environment validation |
| `npm run typecheck` | Verify TypeScript |
| `npm run audit:client` | Check client bundles for server secrets |
| `npm run check` | Run TypeScript and automated tests |
| `npm run build` | Verify production compilation |

### Playwright Setup

```bash
npx playwright install chromium
npm run test:e2e
```

### Offline Regression Testing

```bash
npm run test:unit
```

For systems with limited available resources:

```bash
npm run test:unit -- --maxWorkers=2
```

### Continuous Integration

GitHub Actions provides automated Build and Test checks for
pull requests targeting protected integration and release branches.

Configured checks include:

- Dependency installation.
- Automated tests.
- Production build.
- TypeScript verification.
- Browser testing.

### Recorded Verification Results

Results below describe documented test runs, not a claim that
every check was rerun on the exact current commit.

| Milestone or Verification | Recorded Result |
| --- | --- |
| Week 1 integration | 152 tests passed; 20 live AI tests skipped |
| Week 3 local integration | 465 tests passed; 23 live AI tests skipped |
| Week 3 Chromium suite | 5 browser tests passed |
| Hosted rollout regression | 455 offline tests passed |
| Instructor authorization | 15 tests passed |
| Classroom PR #33 | 494 local tests passed |
| Focused practice persistence | 536 tests passed; 33 skipped |
| Week 4 study guidance | 557 tests passed |
| Week 4 targeted practice verification | 571 tests passed; 33 skipped |
| EXQ-133 focused scenarios | 14 scenarios passed |

The Week 4 targeted practice verification reported zero failures
across its documented 63-file Vitest suite.

Skipped tests included opt-in live AI and local Supabase tests.

The test totals above come from different snapshots and
verification scopes. They must not be added together or interpreted
as a single current regression run.

### Test Coverage Areas

- Authentication and session handling.
- Account profile persistence.
- Subject and topic ownership.
- Row-level security.
- Database migration upgrades.
- Reference note snapshot protection.
- AI response validation.
- Concept-based scoring.
- Fixed-rubric consistency.
- Duplicate submissions.
- Retry handling.
- Request rate limits.
- Linked revisions.
- Attempt history.
- PDF extraction.
- Quest assignment.
- XP reward duplication prevention.
- XP animation and reduced-motion behavior.
- Instructor grant authorization.
- Pending classroom access controls.
- Focused practice evaluation and persistence.
- Study guidance.
- Application error handling.

### Live AI Testing

Live AI tests are opt-in.

Routine automated checks use mocked providers, reproducible
fixtures, or offline evaluation implementations.

Live benchmarks require approved API credentials and spending
authorization.

No live model quality claim should be inferred solely from
passing mocked evaluation tests.

---

## Deployment

ExplainQuest uses Vercel for development previews and
application hosting.

The `development` branch serves as the team integration branch.

The development preview has been verified for signed-in
daily quest loading following the December 14 database rollout
and branch-specific configuration update.

### Deployment Configuration

The deployed application requires:

- Correct Supabase project settings.
- Valid server-only credentials.
- Approved database migrations.
- OpenAI API configuration for live evaluation.
- Successful application compilation.
- Successful integration checks.

Environment variables must be configured for the appropriate
deployment environment.

### Deployment Status

| Environment | Status |
| --- | --- |
| Local development | Supported |
| Local Supabase | Supported |
| Vercel development previews | Available |
| Hosted development database | Week 3 rollout verified |
| General public production release | Not yet released |

A successful preview deployment does not establish completion
of all authenticated workflows.

---

## Project Structure

```text
explainquest/
|
|-- .github/
|   `-- workflows/
|       `-- ci.yml
|
|-- docs/
|   |-- ai-benchmark/
|   |-- ai-rubric-smoke/
|   |-- PROJECT-CONTEXT.md
|   |-- WEEK-3-MILESTONE.md
|   |-- ROLLOUT-REVIEW.md
|   `-- EXQ verification and handoff documentation
|
|-- e2e/
|   |-- feedback.spec.ts
|   `-- quests.spec.ts
|
|-- public/
|
|-- scripts/
|   |-- audit-client.mjs
|   |-- score-ai-benchmark.mjs
|   |-- test-auth-profile.ps1
|   |-- test-database.mjs
|   |-- test-env.mjs
|   `-- test-review-queue.mjs
|
|-- src/
|   |-- app/
|   |   |-- api/
|   |   |   |-- auth/
|   |   |   |-- attempts/
|   |   |   |-- materials/
|   |   |   |-- subjects/
|   |   |   |-- topics/
|   |   |   |-- quests/
|   |   |   |-- review-queue/
|   |   |   `-- evaluate/
|   |   |-- account/
|   |   |-- topics/
|   |   |-- notes/
|   |   |-- import/
|   |   |-- explain/
|   |   |-- history/
|   |   |-- retry/
|   |   |-- revise/
|   |   |-- review/
|   |   |-- ai-test/
|   |   |-- crash-test/
|   |   |-- globals.css
|   |   |-- layout.tsx
|   |   `-- page.tsx
|   |
|   |-- components/
|   |   |-- auth/
|   |   |-- explain/
|   |   |-- history/
|   |   |-- notes/
|   |   |-- review/
|   |   |-- topics/
|   |   |-- toast/
|   |   |-- DailyQuests.tsx
|   |   |-- QuestProgress.tsx
|   |   `-- ScreenLinks.tsx
|   |
|   `-- lib/
|       |-- Authentication services
|       |-- Validation contracts
|       |-- Material services
|       |-- Evaluation services
|       |-- Concept scoring
|       |-- Fixed-rubric pipeline
|       |-- Attempt persistence
|       |-- PDF extraction
|       |-- Instructor authorization
|       |-- Targeted evaluation
|       |-- Practice persistence
|       `-- Study guidance
|
|-- supabase/
|   |-- migrations/
|   |-- drafts/
|   `-- SQL verification scripts
|
|-- tests/
|   |-- fixtures/
|   |-- support/
|   `-- Automated tests
|
|-- .env.example
|-- .gitignore
|-- AGENTS.md
|-- next.config.mjs
|-- package.json
|-- package-lock.json
|-- tsconfig.json
|-- LICENSE
`-- README.md
```

The structure above summarizes primary implementation areas
and is not an exhaustive file-by-file inventory.

The LICENSE file is being added through PR #34.

---

## Development Workflow

ExplainQuest follows a Feature Branch Workflow.

### Branch Organization

| Branch | Purpose |
| --- | --- |
| `main` | Release branch |
| `development` | Team integration branch |
| Contributor and feature branches | Individual implementation and review |
| Fix branches | Focused defect corrections |
| Documentation branches | Documentation and administrative changes |

### Standard Development Process

1. Update the local development branch.
2. Create or update a feature branch.
3. Associate the work with the appropriate Jira issue.
4. Implement the assigned functionality.
5. Run relevant automated tests.
6. Commit changes with descriptive messages.
7. Push the feature branch.
8. Open a pull request targeting `development`.
9. Obtain the required peer review.
10. Resolve feedback and merge conflicts.
11. Verify automated checks.
12. Merge approved changes into `development`.

Example:

```bash
git checkout development
git pull origin development
git checkout -b feature/EXQ-example
```

Commit and push:

```bash
git add .
git commit -m "EXQ-example: Implement feature"
git push -u origin feature/EXQ-example
```

### Coding Expectations

- Preserve existing team contributions.
- Use descriptive commit messages.
- Maintain separation between frontend and backend responsibilities.
- Validate external inputs.
- Protect credentials.
- Avoid exposing student information.
- Preserve database migration history.
- Keep application contracts consistent.
- Add relevant automated tests.
- Document implementation limitations.
- Obtain approval before modifying shared infrastructure.

---

## Pending Pull Requests

The following pull requests are open as of
the December 17, 2026 repository snapshot.

### PR #33 — Instructor Classes and Reference Materials

**Status: Pending Merge**

[View Pull Request](https://github.com/Rodford/explainquest/pull/33)

Associated Jira work:

- EXQ-119 — Classes and membership storage.
- EXQ-120 — Class reference material storage.
- EXQ-121 — Instructor class and material service operations.
- EXQ-122 — Authorization and classroom verification.

This pull request introduces instructor-owned classroom
functionality and student enrollment protection.

Documented local verification includes:

- 494 automated tests passed.
- TypeScript verification passed.
- Production build passed.

Required follow-up:

- Peer review.
- Merge into development.
- Coordinate migration ordering and hosted rollout.
- Integrate instructor-facing HTTP routes and screens.
- Verify authenticated classroom workflows.

### PR #34 — MIT License

**Status: Pending Merge**

[View Pull Request](https://github.com/Rodford/explainquest/pull/34)

This pull request introduces the MIT LICENSE file.

The licensing requirement is complete when the approved
LICENSE, README declaration, and package metadata are consistent
and merged into the appropriate branch.

Required follow-up:

- Confirm team licensing approval.
- Confirm copyright attribution.
- Synchronize README and package metadata.
- Obtain peer review.
- Merge the licensing changes.

---

## Project Status and Roadmap

### Completed or Implemented Foundations

- [x] Initial project architecture.
- [x] Database schema.
- [x] Authentication backend.
- [x] Live student account interface.
- [x] Student profile persistence.
- [x] Verified backend identity.
- [x] Subject and topic management services.
- [x] Subject and topic management APIs.
- [x] Reference note persistence backend.
- [x] PDF text extraction service.
- [x] PDF upload API.
- [x] Explanation validation.
- [x] AI evaluation integration.
- [x] Structured evaluation feedback.
- [x] Concept-based scoring.
- [x] Fixed-rubric research pipeline.
- [x] Rubric and evaluation metadata persistence.
- [x] Nullable evaluation scores.
- [x] Duplicate-submission protection.
- [x] Evaluation retries and usage limits.
- [x] Immutable attempt snapshots.
- [x] Linked revision persistence.
- [x] Attempt history backend.
- [x] Authenticated history integration.
- [x] Review queue backend.
- [x] Daily quest assignment.
- [x] XP rewards and duplicate reward protection.
- [x] Level and progress calculations.
- [x] XP and level transition animation.
- [x] Week 3 hosted database rollout.
- [x] Development preview quest loading verification.
- [x] Trusted instructor grant foundation.
- [x] Focused practice backend implementation.
- [x] Study guidance backend implementation.
- [x] Targeted accessibility improvements.
- [x] Automated testing and continuous integration.

### In Progress or Awaiting Integration

- [ ] Complete authenticated subject and topic navigation.
- [ ] Connect the standalone notes screen to live persistence.
- [ ] Complete authenticated PDF import and save workflow.
- [ ] Verify full password recovery completion.
- [ ] Complete general authenticated explanation navigation.
- [ ] Connect the standalone review screen to live data.
- [ ] Integrate focused practice routes and student screens.
- [ ] Display focused practice history and clearly labeled scores.
- [ ] Verify hosted instructor grant migration rollout.
- [ ] Review and deploy focused practice migration.
- [ ] Merge instructor class and material services.
- [ ] Connect instructor class management APIs and screens.
- [ ] Verify complete authenticated classroom workflows.
- [ ] Finalize repository licensing consistency.
- [ ] Complete full authenticated staging walkthrough.
- [ ] Expand accessibility and responsive testing.

### Planned Enhancements

- [ ] Achievement awards and badges.
- [ ] Study streak tracking.
- [ ] Expanded progress dashboard.
- [ ] Adaptive study recommendations.
- [ ] Voice-based explanations.
- [ ] Editable voice transcription.
- [ ] Friend challenges.
- [ ] Invitations and collaborative learning.
- [ ] Student-led instructor review.
- [ ] Expanded account management.
- [ ] General public production release.
- [ ] Dedicated mobile application feasibility.

Roadmap status represents implementation availability
and integration progress; it does not supersede Jira's formal
acceptance criteria or sprint assignments.

---

## Known Limitations

ExplainQuest remains under active capstone development.

Current limitations include:

- Several standalone screens intentionally use mock data.
- A new account cannot yet complete every study material workflow
  through live application screens alone.
- The signed-in quest workflow requires existing owned topics and
  sufficient reference notes.
- Sparse or contradictory notes may produce unassessed feedback.
- AI-generated evaluations may be incorrect or incomplete.
- Mock provider tests do not establish live grading consistency.
- The fixed-rubric pipeline is not the default production evaluator.
- Focused practice backend functionality is not yet exposed through
  a complete authenticated student interface.
- Focused practice and instructor grant hosted rollout require
  separate confirmation.
- Instructor classroom services are pending merge.
- The full classroom experience requires additional API and UI work.
- Image-only PDFs require future OCR support.
- Hosting request-size restrictions may affect PDF uploads.
- Achievements and study streaks are not complete user-facing features.
- Full password reset completion requires additional verification.
- Comprehensive accessibility certification has not been completed.
- The complete production release has not occurred.

Development previews, demonstration screens, automated
tests, and locally verified functionality should be distinguished
from fully released production features.

---

## Development Team

ExplainQuest is developed by a three-member Computer Science
capstone team at Full Sail University.

### Rodney Ford

**Database, Backend Development, Authentication, Integration,
and Repository Management**

Responsibilities and contributions include:

- PostgreSQL and Supabase architecture.
- Database schema and migration development.
- Authentication and secure identity handling.
- Student profile persistence.
- Data ownership and Row-Level Security.
- Subject and topic backend services.
- Explanation attempt persistence.
- Retry and revision protection.
- Evaluation metadata persistence.
- PDF extraction.
- Hosted database migration coordination.
- Instructor authorization and classroom database development.
- Integration review.
- Repository management.
- Technical documentation.

### Aric Sydow

**AI Systems, Evaluation, Learning Systems, and Automated Testing**

Responsibilities and contributions include:

- AI evaluation integration.
- Structured educational feedback.
- Concept-based scoring.
- Evaluation consistency research.
- Fixed-rubric development.
- Daily quest assignment.
- XP rewards and progression systems.
- Follow-up question behavior.
- Targeted practice evaluation.
- Focused practice persistence.
- Study guidance.
- XP animation and level transitions.
- Automated testing.
- Evaluation benchmarks.
- Continuous integration support.
- Technical research and verification.

### Dustin Curnutt

**Frontend Development, UI/UX, and Application Integration**

Responsibilities and contributions include:

- Frontend interface development.
- Account and authentication components.
- Subject and topic management interfaces.
- Reference note editing.
- PDF import interfaces.
- Explanation workspace.
- Feedback presentation.
- Evaluation retry interfaces.
- Linked revision interfaces.
- Attempt history interfaces.
- Review queue interface.
- User experience and responsiveness.
- Accessibility improvements.
- Frontend and backend integration.

### Shared Team Responsibilities

- Sprint planning.
- Feature design.
- Peer review.
- Quality assurance.
- Integration testing.
- Documentation.
- Capstone milestone delivery.
- Application demonstrations.
- Project communication.

Individual commit and pull request history provides additional
detail regarding authorship and implementation contributions.

---

## License

ExplainQuest is licensed under the MIT License.

See the [LICENSE](LICENSE) file for the complete license terms.

Third-party dependencies remain subject to their respective licenses.

---

## Support

For project-related questions, issues, and development coordination:

- [GitHub Repository](https://github.com/Rodford/explainquest)
- [GitHub Issues](https://github.com/Rodford/explainquest/issues)
- [GitHub Pull Requests](https://github.com/Rodford/explainquest/pulls)
- [Jira Sprint Board](https://student-team-wabf4ab8.atlassian.net/jira/software/projects/EXQ/boards/2/backlog?epics=visible)
- [Figma Wireframe](https://www.figma.com/design/VWKEOiyYB63NUtq6vi3Wni?node-id=62-1782)

When reporting a defect, include:

- Steps to reproduce.
- Expected behavior.
- Actual behavior.
- Relevant application environment.
- Error messages.
- Sanitized screenshots when appropriate.

Never include authentication tokens, API keys, passwords,
or private student information in public issue reports.

---

## Acknowledgments

ExplainQuest is being developed as part of the Bachelor of
Science in Computer Science program at Full Sail University.

The development team acknowledges the guidance and feedback
provided by instructor Patrick Kelly throughout the capstone
development process.

The project also acknowledges the open-source technologies,
frameworks, libraries, and developer tools that support
its development.

---

**ExplainQuest**

*Learn it. Explain it. Master it.*