# EXQ-123: Instructor Editing and Student Class-Material Journeys (Prototype)

## Goal

A small, fixture-backed prototype of the first instructor and student
class-material journeys, built before the screens are connected to backend
services. Nothing here calls the server or persists data.

## What's included

### Instructor journey (`InstructorClassWorkspace`)
- Select a provisioned class.
- List the material in that class.
- Create new material (title + content).
- Edit saved material.

### Student journey (`StudentClassReader`)
- Select an enrolled class.
- Open and read a material.

### States represented
All driven by the scenario switcher on `/classes`:

| State | How to see it |
|---|---|
| Loading | Every scenario (mock delay) shows "Loading..." briefly |
| Empty | "Instructor - class with no material", "Student - enrolled, no material" |
| Access denied | "Instructor - access denied" |
| Save success | "Instructor - classes & material" -> create or edit -> success banner |
| Save failure | "Instructor - save fails" -> create or edit |
| Load failure | "Instructor - load fails" |

## Files

- `src/lib/classroom-client.ts` - fixture client, types, and `makeMockClassroom`.
- `src/components/classroom/InstructorClassWorkspace.tsx`
- `src/components/classroom/StudentClassReader.tsx`
- `src/app/classes/page.tsx` - scenario switcher.
- `src/components/ScreenLinks.tsx` - added a "Classes" link.
- `tests/classroom-client.test.ts`, `tests/classroom-ui.test.tsx`

## Conventions followed

- Mirrors the `materials-client.ts` pattern: a client interface with a
  `makeMock*` factory and discriminated-union result types, so a real client can
  replace the mock without changing the components.
- Reuses existing layout (`.container`, `.panel`) and the `.explain-demo-bar`
  scenario-bar pattern.
- Reuses `.explain-alert` for failure and access-denied states, so the warning
  icon cue added in EXQ-127 carries over. The success banner adds a check-mark
  cue for the same reason (not color alone).

## Alignment with the class/material contract (classes.server.ts)

The fixture types are deliberately matched to the real server contract that
landed in `classes.server.ts`:

- `ClientClass` mirrors `ClassRecord` (`id`, `name`).
- `ClientClassMaterial` mirrors `ClassMaterial` (`id`, `classId`, `title`,
  `content`, `updatedAt`).
- `MaterialDraft` mirrors `materialInput` (`title`, `content`).
- The access-denied state matches `checkInstructorGrant` -> 403 "Instructor
  access is required.".

When a real client replaces `makeMockClassroom`, the components should not need
changes. Server-side ownership rules (only the owning instructor can manage a
class) are enforced in `classes.server.ts`, not in this prototype.

## Boundary (explicitly out of scope)

- No invitation system.
- No enrollment UI.
- No analytics dashboard.
- No claim that prototype data is persistent (mock state resets on reload and
  when the scenario changes).

## Review notes

Agreed changes from Rodney and Aric will be recorded here.

- [ ] Rodney (access/data contract alignment):
- [ ] Aric (AI/eval touchpoints, if any):