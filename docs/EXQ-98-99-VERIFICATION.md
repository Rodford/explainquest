# EXQ-98 / EXQ-99 — Owned subjects and topics

## Service contract for Dustin (EXQ-106/107)

Import ownedMaterials from src/lib/materials.server.ts and create the service once per
request. The factory calls authenticate(request); do not provide a user ID or admin client.
All queries use the verified student's RLS-scoped Supabase client and explicit owner filters.

```typescript
const materials = await ownedMaterials(request);
const subject = await materials.createSubject({ name: 'Computer Science' });
const topic = await materials.createTopic({ subjectId: subject.id, title: 'Loops' });
```

| Method | Input | Result |
| --- | --- | --- |
| listSubjects | none | subject array, empty if none |
| getSubject | subject UUID | subject record |
| createSubject | { name } | created subject |
| updateSubject | subject UUID, { name } | renamed subject |
| deleteSubject | subject UUID | { id } of deleted subject |
| listTopics | owned subject UUID | topic array, empty if none |
| getTopic | topic UUID | topic record |
| createTopic | { subjectId, title } | created topic |
| updateTopic | topic UUID, { title?, subjectId? } | updated topic; at least one field required |
| deleteTopic | topic UUID | { id } of deleted topic |

Subject records: id, user_id, name, created_at, updated_at.
Topic records: id, user_id, subject_id, title, created_at, updated_at.
Lists are ordered by created_at then id and subject to the configured Supabase result limit
(currently 1000); pagination is not part of these tickets.

Names/titles are trimmed and must contain 1–200 characters. IDs must be UUIDs. Unknown
fields, including userId/user_id, are rejected. Topic moves are allowed only between the
same student's subjects. Parent ownership checks are backed by existing composite foreign
keys and RLS, including if a parent changes between requests.

Pass thrown errors through the existing errorResponse helper:
- 400: invalid fields/identifiers or database validation constraint.
- 401: missing/invalid identity, from authenticate.
- 404: missing or inaccessible material/parent; both use the same message. Permission
  denial also returns this generic response without leaking database diagnostics.
- 409: duplicate/conflicting write, serialization conflict or deadlock; reload before retry.
- 503: database-service errors or Auth outage. Unexpected thrown exceptions remain safely
  hidden by errorResponse's generic 500 handling.

A zero-row update/delete is 404, never a success. No write uses a service-role fallback.
The module provides backend functions only: HTTP routes and screens are unchanged.
Dustin should wire these functions into EXQ-106/107 and provide deletion confirmation.

## Deletion and data preservation

Against the committed migrations, deleting a topic cascades its reference notes, attempts
(including linked originals/revisions), and evaluations. Deleting a subject additionally
cascades its topics. Tests confirm that another student's records remain unchanged.
Editing reference notes does not alter saved explanation/note snapshots.

The separate EXQ-94 quest/deletion SQL files remain unmerged drafts under supabase/drafts.
They revoke direct subject/topic deletion and add protected confirmation RPC behavior.
This change does not apply those drafts or bypass their restrictions. If they are promoted,
coordinate the deletion contract with this service before deploying: its direct deletes
will fail closed under the revoked grants. Existing topic-deletion RPC routes were not
changed. No new migration or tables were needed for EXQ-98/99.

## Reproduce

Use installed dependencies, a compatible Node runtime (verified with Node 24), and the local
Supabase stack with the committed migrations. No reset or hosted database access is needed.

```powershell
npm run typecheck
npx --no-install vitest run tests/materials-service.test.ts tests/authenticate.test.ts tests/authenticate-exq104.test.ts tests/routes-validation.test.ts tests/topic-deletion-db.test.ts --reporter=verbose
.\scripts\test-auth-profile.ps1 -TestFile tests/materials.local.test.ts
```

The existing local runner now accepts a restricted TestFile choice. Its default still runs
EXQ-96/97. Pass -NodePath 'C:\path\to\node.exe' if the default Node runtime is incompatible.
Local integration tests are skipped unless explicitly enabled by this runner.

## Evidence

- TypeScript passed after correcting test-client typings.
- 58 tests passed across five focused service/auth/route/deletion suites.
- 9 real local database integration tests passed using two authenticated students.
- Verified subject CRUD, topic CRUD/movement, input rejection, forged ownership, missing
  parents, denied writes leaving rows unchanged, cascading topic/subject deletion, and
  unchanged original snapshots after notes edits.
- Database operations under test use public/student credentials, not service-role bypass.
- Admin credentials are used only to seed server-managed attempt/evaluation fixtures,
  inspect cascade results, and remove the two generated fixture accounts. Teardown asserts
  profile deletion. Existing user accounts are not touched.
- All tests use fixture evaluation data; no paid AI requests or hosted changes.
- Nothing committed, pushed, or merged by this implementation step.

Reference: https://supabase.com/docs/reference/javascript/delete