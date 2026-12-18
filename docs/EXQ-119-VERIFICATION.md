# EXQ-119 — Instructor classes and controlled enrollment

The [class migration](../supabase/migrations/20261216204606_exq119_classes_and_memberships.sql) depends on the EXQ-118 instructor grant. Use an authenticated user-scoped client. Insert a class with its name and read back its generated ID. The database derives the owner from the session. Only the current, granted owner can rename the class or manage its roster.

Enrollment uses the unique pair of class ID and student profile ID. For a repeatable enrollment operation, insert with ON CONFLICT (class_id, student_id) DO NOTHING. For removal, delete by both IDs. Students can see their own membership and enrolled classes. The owner can see the roster.

## Verification

Run `npx --no-install vitest run tests/class-storage.test.ts`. The disposable PostgreSQL test applies the full migration chain. It exercises class creation with a returned ID, duplicate enrollment, owner ID protection, name validation, roster isolation and student permissions. Both storage tests passed. See [EXQ-120](EXQ-120-VERIFICATION.md) for the reading workflow.
