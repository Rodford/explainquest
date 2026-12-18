# EXQ-120 — Class reference materials

The [material migration](../supabase/migrations/20261216204608_exq120_class_materials.sql) follows EXQ-119. A material belongs to one class and stores a nonblank title, plain text content, and database-managed timestamps. The granted owner can create a reading or edit its title and content. Enrolled students can read it. Removing enrollment takes effect on the next database request.

For the EXQ-121 server operations, use the authenticated user-scoped client. Filter a single-material read or update by both class_id and id so the material belongs to the class named in the request. Check the affected rows when updating. Row-level security can return zero rows when the caller lacks access.

## Verification

Run `npx --no-install vitest run tests/class-storage.test.ts`. The focused rerun passed both tests. It checked persistence after an edit, an enrolled student's read, a denied edit, isolation from another instructor, a protected class ID, removal of enrollment, instructor grant revocation and anonymous access.

The broader Vitest run passed 489 tests across 54 files with the opt-in live and local suites excluded. TypeScript passed with `--noEmit`. Verification used a disposable database with the project migrations. Hosted rollout and browser verification are separate steps.
