# EXQ-122 — Instructor class and material isolation

From the repository root run:

~~~powershell
npx --no-install vitest run tests/instructor-grants.test.ts tests/class-storage.test.ts --reporter=verbose
~~~

The suites create disposable PostgreSQL databases with PGlite, load the ordered migrations, and switch database roles and user identities. They exercise the database policies independently of the server's permission checks.

| Scenario | Verified result |
| --- | --- |
| Granted owner | Creates a class and reading, edits saved text, enrolls and removes a student. Repeating the enrollment keeps one row. Repeating removal succeeds. |
| Enrolled student | Reads saved text. Editing affects zero rows. Adding material and self-enrollment are denied. |
| Unenrolled student | Class, roster and reading queries return zero rows. |
| Other instructor | Cannot see the class or its materials or remove its members. |
| Cross-class edit | Filtering by one owned class and another class's material ID updates zero rows. The original text survives. |
| Removed member | The next read returns zero rows. |
| Revoked instructor | An existing session loses management access. |
| Anonymous visitor | Material reads are denied. |

These checks passed locally on December 17, 2026. The HTTP service contract tests use mocked database responses and run separately. Browser verification of the new instructor and student journeys belongs to EXQ-128.
