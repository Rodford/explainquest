# EXQ-126: Read-Only Student Reader, Connected to Persistent APIs

Lets a signed-in student find and read instructor-provided reference material for
the classes they are enrolled in, with no way to change it.

## What changed

- `ClassroomClient` gained `getMaterial(classId, materialId)`; implemented in both
  `makeMockClassroom` and `realClassroomClient`. The real one calls the scoped
  single-material route `GET /api/classes/{classId}/materials/{materialId}`.
- `StudentClassReader` now fetches the selected material by id (fetch-on-select)
  instead of reading it out of the list, so the reader exercises the scoped
  endpoint and can show a distinct missing-material state.
- `src/app/classes/read/page.tsx`: the live student reader, rendering
  `StudentClassReader` against `realClassroomClient(studyFetch)`. Mirrors the
  `/account` -> `/account/live` and `/classes/manage` conventions.

## How the "Done when" items are met

- Sees only enrolled classes: `GET /api/classes` is server-scoped (students see
  classes they are a member of).
- Selecting a class lists its material: `GET /api/classes/{id}/materials`.
- Selecting material shows its saved title and content: `getMaterial` loads the
  selected material by id and renders it.
- Read-only: the reader has no create/edit/delete controls at all.
- Refresh reloads saved material: data comes from the API, so a reload re-fetches.
- States handled: loading (classes, material list, material detail), empty
  (no classes, no material), missing-material (single read 404 -> "This material
  is no longer available."), and access-denied (surfaced from the API message).
- Identifier scoping: `tests/classroom-client.test.ts` verifies that
  `getMaterial` for a material id under the wrong class returns `notFound` rather
  than the other class's content, for both the mock and the real client (404).

## Coordination / boundary

- Follows EXQ-123 (prototype) and EXQ-124 (APIs). Membership is provisioned by
  Rodney's controlled backend process for this version.
- No self-enrollment, invitations, student editing, or copying material into
  personal topics.

## Reachability / nav

Lives at `/classes/read`, reachable by URL like `/account/live` and
`/classes/manage`. Role-aware nav (sending students here and instructors to the
editor) still waits on the instructor-status signal flagged in EXQ-125.