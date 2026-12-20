# EXQ-125: Instructor Class-Material Editor, Connected to Persistent APIs

Wires the EXQ-123 instructor editor to the real EXQ-124 routes so instructors
manage plain-text reference material that actually persists.

## What changed

- `src/lib/classroom-client.ts`: added `realClassroomClient(fetchImpl)`, which
  calls the EXQ-124 endpoints and normalizes every response to a
  `ClassroomResult`. The live page passes `studyFetch` (from `auth-client`) as
  the fetch impl, so the session bearer token is attached and requests stay on
  same-origin `/api/` paths.
- `ClassroomClient.updateMaterial` now takes `(classId, materialId, patch)` to
  match the nested route `PATCH /api/classes/{classId}/materials/{materialId}`.
  The mock and the editor's call site were updated to match.
- `InstructorClassWorkspace` gained a `canManage` prop (default `true`) that hides
  the create/edit controls when `false`.
- `src/app/classes/manage/page.tsx`: the live instructor editor, rendering the
  workspace against `realClassroomClient(studyFetch)`. Mirrors the existing
  `/account` -> `/account/live` convention.

## How the "Done when" items are met

- Select an owned class and see its saved material: the editor loads real classes
  (`GET /api/classes`) and materials (`GET /api/classes/{id}/materials`).
- Create material and reopen for editing: `POST` then `PATCH` through the editor.
- Saved changes survive a refresh: data comes from the database via the API, not
  in-memory state, so a reload re-fetches the saved material.
- Loading, empty, validation, save-success, save-failure states: handled by the
  EXQ-123 workspace. Validation (400) and permission (403) responses surface in
  the save-failure alert; a successful save shows the success banner.
- Tests: `tests/classroom-client.test.ts` covers the create and edit flow against
  the real client (mocked fetch) plus error cases (403 -> accessDenied,
  400 -> saveFailure).

## Student editing controls

Students use the read-only reader (EXQ-126); the instructor editor is a separate
surface. The hard guard is server-side: `classes.server.ts` enforces class
ownership, so a student's create/update returns 403 and is surfaced, not applied.
The `canManage` prop lets any non-instructor rendering of the editor drop the
controls entirely.

### Flagged to Rodney (contract gap)

There is no client-readable "am I an instructor" signal, so the editor cannot
gate controls or nav by role at runtime; it relies on surface separation plus the
server 403. A small instructor-status read (e.g. `GET /api/instructor` ->
`{ instructor: boolean }`) would let the live page set `canManage` by role and let
nav route students to the reader and instructors to the editor. Raising with
Rodney rather than adding an endpoint inside this frontend card.

## Boundary (per the card)

Existing layout conventions preserved. No rich-text editor, no PDF-import changes,
no class-creation screen, no invitations, no analytics.

## Reachability / nav

The live editor lives at `/classes/manage`, reachable by URL like
`/account/live`. Adding it to the primary nav is deferred until role-aware routing
is decided (see the flagged gap), so students aren't linked straight into the
instructor surface.