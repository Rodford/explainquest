# EXQ-118: Trusted instructor access

Week 4 · Rodney Ford · Verified locally on December 16, 2026.

An existing student account gains instructor access when a trusted administrator adds a grant for its profile UUID. The backend checks the grant on every instructor request. Revoking it takes effect on the next request, including for a user who stays signed in.

## Provision and revoke

Use a trusted administrative database connection. Confirm the instructor's identity and bind their verified public.users UUID to $1 in the applicable statement. These are separate operations.

Grant access (safe to repeat):

~~~sql
insert into public.instructor_grants (user_id)
values ($1)
on conflict (user_id) do nothing;
~~~

Revoke access:

~~~sql
delete from public.instructor_grants where user_id = $1;
~~~

## Backend handoff

Call [requireInstructor(request)](../src/lib/instructor.server.ts) at the start of an instructor-only handler. It authenticates the bearer token, checks the verified user's grant with their user-scoped database client, and returns the session. Missing or invalid credentials return 401, a missing grant returns 403, and a database lookup error returns 503. Each class operation must also check ownership of the requested class.

The [migration](../supabase/migrations/20261216161130_exq118_instructor_grants.sql) limits authenticated users to reading their own grant. The service role can grant and revoke access. The [EXQ-117 contract](EXQ-117-CLASS-MATERIAL-CONTRACT.md) defines the class and material permissions that build on this check.

## Local verification

From the repository root:

~~~powershell
npx --no-install vitest run tests/instructor-grants.test.ts tests/instructor-guard.test.ts tests/authenticate.test.ts --reporter=dot
npm run typecheck
~~~

Recorded result: 3 test files passed, 15 tests passed, and TypeScript completed successfully.

The database test applied the full migration chain in a disposable database. It verified that a student cannot grant themselves access, an instructor can see only their own grant, ordinary clients cannot revoke grants, anonymous reads are denied, and revocation takes effect in the same database session. The backend tests covered verified identity, missing grants, failed lookups, and invalid authentication.

Verification scope: local database and backend tests. Hosted rollout and browser integration are separate.
