# EXQ-121 — Class and material server operations

Create the service once per incoming request with `await classService(request)` from `src/lib/classes.server.ts`. Authentication supplies the student ID and user-scoped Supabase client. The database enforces row permissions during each operation.

| Operation | Return value |
| --- | --- |
| listClasses() | Visible classes with id and name |
| createClass({ name }) | Created class |
| enrollStudent(classId, studentId) / removeStudent(classId, studentId) | Void on success, including a repeated operation |
| listMaterials(classId) | Visible readings, ordered by creation time and ID |
| createMaterial(classId, { title, content }) | Saved reading |
| updateMaterial(classId, materialId, patch) | Updated reading |

A reading contains id, classId, title, content and updatedAt. The service accepts title, content or both for an edit. It rejects unknown write fields, checks the current grant for management operations and filters edits by both identifiers. A missing session returns a 401 error. Invalid input returns 400. An enrolled reader attempting management receives 403. An inaccessible or absent class returns the same 404 error.

For EXQ-124, wrap lists as `{classes}` or `{materials}`, return 201 for creation and 204 for membership changes, and use private, non-cacheable responses. The request schemas are exported for use with the existing parseBody helper.

Run `npx --no-install vitest run tests/class-service.test.ts` for request validation, access errors and cross-class edit filtering. See the [database verification](EXQ-122-VERIFICATION.md) for storage enforcement.
