# EXQ-34 — shared input validation

Prepared November 21, 2026 for Rodney Ford. Local implementation and 45 automated tests passed. No GitHub push, hosted application deployment, or Jira changes were made.

## What is ready

Shared Zod schemas in `src/lib/validation.ts` cover signup, signin, recovery, subject creation, topics, reference notes and explanation/revision submission. Types are inferred directly from each schema, including the distinction between raw form input and normalized explanation input. No separate manually maintained input interfaces are needed.

`src/lib/http.ts` validates JSON requests before downstream processing, limits streamed request bodies to 256,000 bytes, rejects invalid UTF-8, and returns HTTP 400 for invalid input. Error bodies include `fieldErrors` for inline form messages and `formErrors` for general errors. Submitted values and unknown property names are not echoed. Error responses use no-store caching.

## Shared contract

| Schema | Accepted fields and boundaries |
|---|---|
| signUpSchema | email: valid address, maximum 254; password: 12–128 |
| signInSchema | email: valid address, maximum 254; password: 1–128 (do not apply new-signup minimum to existing accounts) |
| recoverySchema | email: valid address, maximum 254 |
| subjectSchema | name: trimmed, 1–200 |
| topicSchema | subjectId: UUID; title: trimmed, 1–200 |
| notesSchema | topicId: UUID; content: 0–50,000, formatting preserved; empty clears notes |
| explanationSchema | topicId and requestKey: UUIDs; explanation: trimmed, 1–10,000; difficulty: beginner/intermediate; priorAttemptId: optional UUID or null, defaults to null |

All objects reject unexpected fields. Ownership is taken from the authenticated session, not from a client-supplied user_id. Scores, trusted feedback and XP cannot be added to an explanation request. Passwords are not trimmed or modified.

String limits are measured with JavaScript string length (UTF-16 code units). The API may therefore reject some emoji-heavy inputs earlier than PostgreSQL's character limit; it will not allow oversized text through to that limit. Limits are implementation defaults for team review: the SDD requires bounded input but does not specify these exact numbers. Password policy should be kept consistent with the Supabase Auth configuration.

## Route coverage

| Route | Validation |
|---|---|
| POST /api/auth/sign-up | signUpSchema |
| POST /api/auth/sign-in | signInSchema |
| POST /api/auth/recover | recoverySchema |
| POST /api/materials/subjects | subjectSchema |
| POST /api/materials/topics | topicSchema |
| POST /api/materials/reference-notes | notesSchema |
| POST /api/attempts | explanationSchema |

Requests must use Content-Type: application/json. Invalid JSON/schema/media type/body size returns HTTP 400. Unsupported actions/resources return HTTP 404. These tests do not claim that successful provider calls or unfinished submission RPCs work end to end.

## Connecting teammate forms

Import the schema into the client form and call `safeParse` before submission. Use the corresponding inferred type for your form or request. The server still validates independently; browser validation is never the trust boundary.

```ts
import { topicSchema, type TopicInput } from '@/lib/validation';

const result = topicSchema.safeParse({ subjectId, title });
if (!result.success) {
  // Display result.error.issues next to the matching form fields.
  return;
}
const input: TopicInput = result.data;
const response = await fetch('/api/materials/topics', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`,
  },
  body: JSON.stringify(input),
});
// On HTTP 400, display fieldErrors and formErrors from the JSON response.
```

Client forms use `ExplanationFormInput` if priorAttemptId may be omitted; parsed server code uses `ExplanationInput`, which always has a nullable priorAttemptId. Signup/signin/recovery each export their own inferred type. Do not import env.server or server-only database modules into a form.

The schemas validate structure, not database ownership, credentials, factual accuracy or safe HTML rendering. Ownership remains enforced by authentication and database policies. Render notes/explanations as text or sanitized Markdown, not unchecked HTML. UI components and additional CRUD server actions belong to teammate work and must import these same rules when they are implemented.

## Evidence

Run `npm ci`, then `npm run check`. To generate a machine-readable report:

```text
npm test -- --reporter=default --reporter=json --outputFile=docs/EXQ-34-test-results.json
```

45 tests passed across two files:

- Schema/parser tests: valid boundaries, invalid types/IDs/difficulty, whitespace-only input, oversized fields, unknown properties, inferred type checks, malformed JSON, UTF-8 errors, content type, streamed body limits and safe error messages.
- Route-handler tests: all seven request paths return 400 before mocked authentication/database/AI work on invalid input; valid inputs proceed, normalized explanation data is passed onward, and unsupported routes return 404.

The route tests call the real handler functions with standard Request/Response objects, while replacing external providers with mocks. No Supabase data is written, emails sent, or OpenAI calls made. TypeScript checking also passes. Live form integration and the complete staging journey are separate verification steps, not claimed by these tests.

## Suggested Jira comment

Implemented shared Zod input schemas and inferred TypeScript types for Auth, Subjects, Topics, Reference Notes and Explanation Submission. Wired validation into all seven existing POST request paths. Invalid requests return HTTP 400 with field-level errors before downstream processing; forged fields, malformed JSON and oversized streamed bodies are rejected without echoing submitted secrets. All 45 local validation/route-handler tests and TypeScript checks passed. Attached source, test report and teammate integration guide. Ready for review; UI integration and live provider/staging testing remain separate work. No GitHub push performed.

Reference: [Zod schemas, parsing and inferred input/output types](https://zod.dev/basics).
