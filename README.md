# ExplainQuest

**Learn it. Explain it. Master it.**

## Introduction

ExplainQuest is a study application built around learning by explaining. Students organize their study material, explain a concept in their own words, receive AI feedback, and revise their explanations to address missing ideas.

The project helps students move beyond rereading notes by making their reasoning visible. Saved explanations and feedback provide a record of improvement, while study quests and progress tracking are designed to encourage consistent practice.

ExplainQuest is a Full Sail University capstone developed by Dustin Curnutt, Robert “Bob” Dresner, Rodney Ford, and Aric Sydow. It is designed for introductory computing students, online and adult learners, and people teaching themselves technical subjects.

## Features

The following describes the **full project scope from the Software Design Document**. Features are organized by their planned release milestone, not presented as a list of completed functionality.

### MVP — Explain, receive feedback, and revise

- **Account access:** Create an account, sign in securely, and recover access.
- **Subjects and topics:** Create and organize study material by subject and topic.
- **Reference notes:** Add and edit notes that provide context for an explanation.
- **Explanation workspace:** Write an explanation in your own words and select a supported difficulty.
- **AI feedback:** Review strengths, gaps, a feedback summary, and a follow-up question.
- **Concept coverage:** See a match score showing how much of the expected material the explanation covers.
- **Revisions:** Submit an improved explanation linked to the original attempt.
- **Attempt history and comparison:** Revisit saved feedback and compare original and revised explanations.
- **Failure recovery:** Preserve submitted explanations when evaluation fails and provide a controlled retry workflow.

### Alpha — Build a study routine

- **Daily quests:** Choose topic-based study objectives with visible completion rules.
- **XP and levels:** Earn progress by completing qualifying quests.
- **Achievements:** Unlock milestones such as a first quest or successful revision.
- **Study streaks:** Track consecutive study days with completed quests.
- **Progress dashboard:** Review activity and progress across subjects.
- **Review queue:** Find topics with unresolved gaps or topics that have not been practiced recently.

Quest completion is designed around a qualifying evaluation, with a proposed 70% coverage threshold to be confirmed during the pilot. Each quest awards XP once. Failed evaluations and results needing more context do not qualify for rewards.

### Beta — More ways to study

- **Voice explanations:** Record speech, review the transcript, and correct it before submission.
- **PDF reference notes:** Extract text from a supported PDF, then review and edit it before saving.
- **Friend challenges:** Invite a classmate to practice an explanation quest in their own workspace.
- **Recommended quests:** Order suggested study activities using the student's recent results.

### Future expansion

A dedicated mobile application and a read-only educator or mentor dashboard are planned beyond the capstone's graded scope.

## How ExplainQuest Works

1. **Choose a topic.** Create or select a subject and topic, then add reference notes.
2. **Explain it.** Write the concept in your own words.
3. **Review feedback.** Read the strengths, gaps, coverage score, and follow-up question.
4. **Revise.** Address missing concepts and submit a linked revision.
5. **Compare and return.** Review attempt history and use the review queue to plan another session.
6. **Build consistency.** As quest features become available, complete objectives and track rewards and study activity.

For example, a student's first loop explanation might cover the condition, body, and update but omit when the loop stops. Feedback identifies that gap. The student adds the stopping condition, then compares the original and revised explanations side by side.

AI feedback is advisory. The match score estimates concept coverage; it is not a grade or a guarantee of correctness. The planned evaluator uses a concept rubric, considers reference-note quality, and requests more context when it cannot make a reliable assessment.

## Design and User Experience

ExplainQuest uses a dashboard and sidebar layout with responsive views for smaller screens. The design includes editable study material, clear Save and Cancel controls, attempt comparison, empty states, validation messages, and recovery paths.

The visual direction uses a violet identity, the Inter typeface, and a graduation-cap logo. Labels and other cues accompany color so important states do not depend on color alone.

[Explore the Figma wireframe and student journey](https://www.figma.com/design/VWKEOiyYB63NUtq6vi3Wni?node-id=62-1782)

## Technologies

| Technology | Role in the project |
| --- | --- |
| Next.js, React, and TypeScript | Web interface, application structure, server routes, and shared types |
| Tailwind CSS | Planned styling system specified in the SDD; not yet installed in the foundation package |
| Supabase PostgreSQL | Study data, relationships, database functions, and row-level access policies |
| Supabase Auth | Account creation, authentication, and identity |
| Supabase JavaScript client | Access to authentication and database APIs |
| OpenAI Responses API | Server-side evaluation of student explanations |
| Zod | Validation of form inputs, request bodies, and environment configuration |
| Vitest and PGlite | Automated application tests and isolated PostgreSQL tests |
| Vercel | Planned hosting and staging deployments |
| Figma | Wireframes, interaction design, and prototype review |
| GitHub and Jira | Source control, code review, and team task tracking |

The SDD proposes the OpenAI SDK; the current foundation adapter calls the Responses API directly from the server. The team will align that adapter during integration. Installed dependency versions are recorded in package.json and package-lock.json.

## Installation

ExplainQuest is designed to run in a modern browser on a desktop, laptop, tablet, or phone. End users will visit the deployed application rather than install a desktop program. An internet connection is required for account access, saved study data, and AI feedback.

**A public application release is not available yet.** The Figma prototype previews the intended experience. Once the application is released, this section will include the live site and account onboarding instructions.

Developers and technical testers can run the current source using the development setup below.

## Development Setup

These commands describe the current foundation and should be checked again when the team's components are merged. Use a complete source checkout; individual Jira ticket ZIPs contain only focused handoff files.

### Prerequisites

- Git.
- Node.js and npm. The current foundation was verified with Node.js 22.19.0 and npm 11.6.0 on Windows.
- Access to an approved Supabase development project.
- An approved OpenAI API key and Responses API model for live evaluation.
- The team's source checkout and development configuration.

### 1. Get the source

Clone the shared repository using the URL from its GitHub **Code** menu, or obtain the complete source from the team. Open a terminal in the directory containing package.json.

```sh
npm ci
```

This installs the dependencies recorded in the lockfile.

### 2. Configure the environment

Copy .env.example to .env.local.

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env.local
```

**macOS or Linux:**

```sh
cp .env.example .env.local
```

Set the following variables using the team's approved development services:

| Variable | Purpose |
| --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | Supabase development project API URL |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Supabase publishable key or compatible legacy anon key |
| SUPABASE_SERVICE_ROLE_KEY | Server-only privileged database access |
| OPENAI_API_KEY | Server-only OpenAI access |
| OPENAI_MODEL | Team-approved Responses API model identifier |

All five are required by the current configuration validator. Missing or blank values prevent the app from building. Valid-looking placeholders do not establish working service connections.

Keep .env.local out of Git. Obtain private credentials through the team's private process and never put them in browser code, issues, or documentation. Only public configuration should use the NEXT_PUBLIC_ prefix.

### 3. Prepare the development database

Ask the database maintainer whether the selected development project is already initialized.

For a new, empty Supabase project, apply the SQL files in supabase/migrations in filename order through the team's migration workflow or the Supabase SQL editor. The migrations expect Supabase's auth.users table and standard database roles.

Do not replay migrations on an initialized project. As the team adds features, new schema changes belong in new migration files.

### 4. Start the app

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000), or the port printed in the terminal. Press Ctrl+C to stop the server.

The current foundation starts with a setup/status page. The complete student interface is still being integrated.

### 5. Validate and compile an initial build

```sh
npm run check
npm run build
npm start
```

- check runs TypeScript checks and automated application tests.
- build compiles a production build using the configured environment.
- start serves the compiled application locally.

A successful build does not prove that external credentials work or that every student workflow is complete. Verify live connections and the integrated experience separately on the development or staging environment.

## Testing and Quality

The team's test plan covers the whole application:

- Registration, sign-in, session handling, and account recovery.
- Subject, topic, and reference-note creation and editing.
- Isolation between students' private records.
- Explanation submission, linked revisions, and saved history.
- AI strengths, gaps, coverage scores, and follow-up questions.
- Invalid responses, provider failures, and safe retry behavior.
- Duplicate submissions and prevention of duplicate quest rewards.
- Quest completion, progress, streaks, and achievements.
- Responsive navigation, validation messages, empty states, and alternate input failures.

AI evaluation testing will use labeled sample explanations to assess accuracy and consistency. The SDD proposes 15 samples across five introductory computing topics, an initial 80% expected-strength/gap detection target, and repeat scores within 10 points. These are test targets, not achieved results.

Available foundation checks:

| Command | Purpose |
| --- | --- |
| npm run check | TypeScript and application tests |
| npm run test:db | Core database verification |
| npm run test:review | Review-queue scenarios and local benchmark |
| npm run test:env | Environment validation and synthetic build checks |
| npm run audit:client | Check built browser artifacts for private credential leakage |

The environment test builds with synthetic credentials. Rebuild with the intended development configuration before serving the app afterward.

The current foundation has 58 passing application tests. This does not represent completion of the full team test plan. Full registration-to-revision testing remains an integration milestone.

## Project Structure

```text
src/
  app/                 Pages, layouts, and API routes
  lib/                 Validation, service access, and shared logic
supabase/
  migrations/          Ordered database changes
  test-*.sql           Database verification scripts
tests/                  Automated application tests
scripts/                Verification and development utilities
docs/                   Technical handoffs and test evidence
.env.example            Environment variable template
package.json            Dependencies and development commands
package-lock.json       Locked dependency versions
```

This reflects the current foundation. The team will extend the structure as interface components, quest systems, and learning features are integrated.

## Team Development Workflow

The SDD defines a shared review process:

1. Create a feature or fix branch from development.
2. Implement the change and run relevant checks.
3. Open a pull request for teammate review.
4. Merge reviewed work into development for integration testing.
5. Promote verified builds to main for releases.

The intended long-lived branches are main and development, with short-lived feature/* and fix/* branches. Branch protection and automation should be configured as the shared repository is finalized.

Track work and bugs in Jira. Include reproduction steps, expected behavior, actual behavior, and useful screenshots in issue reports. Remove credentials and personal information from reports.

## Contributors

| Team member | Primary responsibility |
| --- | --- |
| Dustin Curnutt | Frontend / UI |
| Robert “Bob” Dresner | Backend / API |
| Rodney Ford | Database / User Management |
| Aric Sydow | AI / Learning Systems |

The team shares responsibility for quests, XP, levels, streaks, achievements, integration, testing, and project documentation.

**Maintained by:** The ExplainQuest capstone team.

**Acknowledgment:** Patrick Kelly provides course instruction and project feedback.

## Project Status and Roadmap

**Pre-alpha — active team development.**

The design covers the complete study experience. Database foundations, validation, review-query logic, and duplicate-submission protection have been implemented and tested in the current foundation. The team's complete interface, final evaluator, live integrations, and deployment have not yet been verified together.

| Milestone | Goal |
| --- | --- |
| MVP | Deliver the complete account → topic → explanation → feedback → revision/history workflow |
| Alpha | Add daily quests, rewards, achievements, streaks, progress, and the review experience |
| Beta | Add voice input, PDF import, friend challenges, and personalized quest ordering |
| Future | Explore a dedicated mobile app and educator/mentor views |

Near-term work focuses on merging team components, completing service configuration, running the full student journey on staging, and fixing integration issues before release.

## License

**License pending team approval.**

The team has not selected an open-source license. No MIT, BSD, or other license grant is included at this stage. The README and a LICENSE file will be updated after the team agrees on licensing.

## Current implementation handoff

The feedback, revision, retry, history and comparison workspace is available at /attempts, with a simulated preview at /attempts/demo. See [Backend sprint 03](docs/BACKEND-SPRINT-03-HANDOFF.md) for verified work, setup instructions and outstanding integration checks. This does not mark the full project scope above as complete.


Topic deletion safeguards are implemented and tested locally. See [EXQ-94 handoff](docs/EXQ-94-HANDOFF.md) for proposed quest tables, required integration changes and remaining hosted acceptance checks.

