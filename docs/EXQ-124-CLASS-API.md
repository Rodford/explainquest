# EXQ-124: Authenticated Class and Reference-Material API

Protected HTTP handlers over the class/material services in `classes.server.ts`
(EXQ-121). These back the instructor editor (EXQ-125) and student reader
(EXQ-126).

## Authentication

Every endpoint requires a Supabase bearer token:

```
Authorization: Bearer <access-token>
```

Identity is taken from the verified session inside `classService`. A user id is
never read from the request body or query string. Missing or invalid tokens
return 401.

## Access rules (enforced in the service, not the handlers)

- Instructor writes (create/update material) require that the caller owns the
  class. A non-owner gets 403.
- Student reads (list classes, list/read material) are scoped to classes the
  caller can see (owner or enrolled member) through the session client. A class
  the caller cannot see returns 404.

## Endpoints

### GET /api/classes
Lists classes the signed-in user can access.

Request:
```
GET /api/classes
Authorization: Bearer <token>
```
Response 200:
```json
[{ "id": "c1", "name": "Intro to Computer Science" }]
```

### GET /api/classes/{classId}/materials
Lists the materials in a class.

Response 200:
```json
[
  { "id": "m1", "classId": "c1", "title": "Welcome", "content": "How this class works.", "updatedAt": "2026-12-01T00:00:00.000Z" }
]
```

### POST /api/classes/{classId}/materials
Creates a material. Instructor-owner only.

Request:
```json
{ "title": "Big-O basics", "content": "Why we measure growth rate." }
```
Response 201:
```json
{ "id": "m2", "classId": "c1", "title": "Big-O basics", "content": "Why we measure growth rate.", "updatedAt": "2026-12-18T22:00:00.000Z" }
```

### GET /api/classes/{classId}/materials/{materialId}
Reads a single material.

Response 200:
```json
{ "id": "m1", "classId": "c1", "title": "Welcome", "content": "How this class works.", "updatedAt": "2026-12-01T00:00:00.000Z" }
```

### PATCH /api/classes/{classId}/materials/{materialId}
Updates a material (title and/or content). Instructor-owner only.

Request:
```json
{ "title": "Welcome and syllabus" }
```
Response 200:
```json
{ "id": "m1", "classId": "c1", "title": "Welcome and syllabus", "content": "How this class works.", "updatedAt": "2026-12-18T22:05:00.000Z" }
```

## Error contract

Errors follow the shared `errorResponse` shape from `http.ts`:

```json
{ "error": "message" }
```

Validation errors add field detail:

```json
{ "error": "Please check the highlighted fields.", "fieldErrors": { "title": ["..."] }, "formErrors": [] }
```

| Status | When |
|---|---|
| 400 | Non-JSON body, body too large, or failed field validation |
| 401 | Missing or invalid session |
| 403 | Caller does not own the class on a write |
| 404 | Class or material not visible to the caller / not found |
| 429 | Rate limited (adds `Retry-After`) |
| 503 | Sign-in verification or class storage temporarily unavailable |

All responses send `Cache-Control: private, no-store` (`no-store` on errors).

## Contract gap flagged to Rodney (EXQ-121)

`classService` has no single-material getter. Rather than add a database query in
the route (the card forbids a duplicate database-service layer), the single read
(`GET .../materials/{materialId}`) reuses `listMaterials`, which already enforces
class visibility, and selects by id. If a dedicated `getMaterial(classId, id)`
is preferred on the service, that is a small addition to `classes.server.ts` and
the handler would switch to it with no behavior change.

## Out of scope (per the card boundary)

- No frontend implementation (that is EXQ-125 / EXQ-126).
- No class creation, invitation, or roster-management endpoints.
- No duplicate database-service layer; all data access goes through
  `classService`.

## Tests

`tests/class-routes.test.ts` mocks `classService` and covers valid requests,
invalid input, missing authentication, and cross-class access attempts
(403 on writes, 404 on reads).