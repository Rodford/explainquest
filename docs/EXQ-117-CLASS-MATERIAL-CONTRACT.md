# EXQ-117: Instructor classes and reference materials

Week 4 implementation contract for Rodney (storage and permissions) and Dustin (API and screens). An instructor saves a reading for a class. An enrolled student opens that same reading after signing in. Removing the enrollment ends access on the next request.

## Records and authority

| Record | Required fields and rules |
| --- | --- |
| Instructor grant | One trusted grant per application user. Provision or revoke through an administrator-controlled operation. Signing up creates an ordinary student. The client cannot grant roles. |
| Class | Database-generated UUID, immutable instructor ID referencing public.users, nonblank name, created and updated timestamps. Derive the instructor ID from the verified session. |
| Membership | Class UUID and student UUID referencing an existing class and profile. The pair is unique. Only the owning instructor with a current grant may manage enrollment through a checked server operation. |
| Class material | Database-generated UUID, immutable class UUID, nonblank title, plain text content and timestamps. Ownership follows the class. Class material is separate from personal topic notes and attempt snapshots. |

## Proposed interface for EXQ-124

Authenticate every request through authenticate(request). All IDs below are UUIDs. Reject unknown write fields, including role and owner IDs. Enforce access in storage as well as in the handler. Return private, non-cacheable responses.

| Method and path | Request and successful response |
| --- | --- |
| GET /api/classes | 200 with {classes: [{id, name}]}. Include owned classes for a current instructor and classes in which the caller is enrolled. An empty list is valid. |
| POST /api/classes | {name} returns 201 with {id, name}. Requires instructor grant. |
| PUT or DELETE /api/classes/{classId}/members/{studentId} | Owner enrolls or removes an existing student. Repeating the operation has the same effect. Return 204. |
| GET /api/classes/{classId}/materials | Owner or enrolled student receives 200 with {materials: [{id, classId, title, content, updatedAt}]}. A visible class with no materials returns an empty list. |
| POST /api/classes/{classId}/materials | Owner sends {title, content}. Return 201 with the saved material. |
| PATCH /api/classes/{classId}/materials/{id} | Owner sends title, content or both. Return 200 with the saved material. Require the material to belong to the named class. |

Use 401 for a missing or invalid session, 400 for invalid input, 403 for a visible class where the caller lacks write permission, and 404 for a missing or inaccessible class or material. Return the same 404 body in both cases. Student views display the saved text as text. Render read-only controls for enrolled students; the server independently enforces the same restriction.

## Acceptance scenarios for EXQ-122 and EXQ-128

1. Instructor A creates a class and saves a reading. Reloading the editor returns the saved title and text.
2. Enroll Student B. B can read the reading after login. A write by B is denied and a subsequent owner read returns the original text.
3. Student C and Instructor D cannot list or open A's class by guessing its UUID. Crossing a material UUID from another class with A's class UUID fails.
4. Remove B's membership. B's next authenticated read loses access even with the same session. A can still read the material.
5. A student sending an instructor field during signup or a write cannot gain a grant. Revoking an instructor grant prevents subsequent management operations.
6. Verify database policies using authenticated database roles and record the results separately from the browser walkthrough. Dustin can build fixtures against the response shapes above while Rodney implements EXQ-118 through EXQ-121.

This contract specifies planned behavior. The routes, database operations and end-to-end verification have their own implementation tickets.

## EXQ-118: provisioning and backend handoff

A verified account starts with no instructor grant. A trusted administrator confirms the instructor's identity and uses their existing public.users UUID. Run the following parameterized operations from a trusted administrative connection, binding $1 to that UUID:

- Grant: `insert into public.instructor_grants(user_id) values ($1) on conflict (user_id) do nothing;`
- Revoke: `delete from public.instructor_grants where user_id = $1;`

Dustin: call requireInstructor(request) from src/lib/instructor.server.ts before instructor-only handlers. It returns the verified userId and user-scoped client. A missing grant returns 403; an unavailable role lookup returns 503. Keep the class ownership check in each storage operation. Future class write policies must check the current grant at write time. Students reading enrolled materials should use authenticate(request) and membership policies.

Local verification: npx vitest run tests/instructor-grants.test.ts tests/instructor-guard.test.ts tests/authenticate.test.ts
