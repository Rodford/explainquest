# EXQ-96 / EXQ-97 — Account profiles and backend identity

## EXQ-96: reuse the existing profile integration

The core migration already creates public.users (the application profile table) and the
explainquest_user_created trigger on auth.users. It inserts one application profile at
Auth account creation, not at email confirmation. The Auth UUID is the profile primary
key. Signing in does not recreate or overwrite the profile. No duplicate table or new
migration is needed for this task.

The running local stack uses automatic email confirmation. The real Auth HTTP test
creates two students via signUp, checks confirmed identities and one matching profile
per account, changes one profile, signs out/in twice, and verifies that the profile
values and creation timestamp survive. It also checks that the second student cannot
read the first student's profile. All fixture accounts are removed through the local
admin API in teardown, and profile cascade cleanup is asserted.

When email confirmation is enabled in another environment, the profile can exist before
confirmation; its existence is not evidence of an authenticated session. Let Auth enforce
confirmation before login, and validate credentials before protected operations. The
emailed-link flow and hosted configuration were NOT tested here. No hosted configuration
was changed. Browser form integration remains Dustin's work.

## EXQ-97: validated identity contract

Call authenticate(request) from src/lib/supabase.server.ts. It accepts an Authorization
Bearer token (scheme case-insensitive), validates it with Supabase Auth getUser(token),
and returns { userId, client }. Use the returned userId for ownership and the returned
student-scoped client for RLS-protected queries. Never replace either with a request-body
or query-string identity. This helper does not read or change the request body.

- Missing/malformed credentials: HttpError 401, Sign in to continue.
- Rejected credentials or missing/anonymous guest identity: HttpError 401,
  Your session is invalid or expired.
- Auth transport failures or service outages: HttpError 503,
  Sign-in verification is temporarily unavailable.

Existing errorResponse maps these to JSON and Cache-Control: no-store. Provider messages
and tokens are never included. Expired-credential behavior is covered with a mocked Auth
401 response; local HTTP verification covers real valid and malformed tokens.

Dustin: keep using this helper from protected handlers. Browser cookie/session transport
integration is separate; this change preserves the existing Bearer contract. No routes
or layouts were replaced. Supabase anonymous guest accounts are rejected because these
student workflows require registered accounts.

## Reproduce

Prerequisites: installed locked dependencies, a compatible Node runtime (verified with
Node 24), Docker and the existing local Supabase stack with committed migrations applied.
This test does not reset the database or invoke OpenAI.

```powershell
npx --no-install vitest run tests/authenticate.test.ts tests/routes-validation.test.ts tests/retry-route.test.ts --reporter=verbose
npm run typecheck
.\scripts\test-auth-profile.ps1
```

If your default Node version is incompatible with the installed test tooling, pass the
absolute path to a compatible Node executable:

```powershell
.\scripts\test-auth-profile.ps1 -NodePath 'C:\path\to\node.exe'
```

The runner reads local CLI status in memory, refuses a non-loopback API, does not print
credentials, and restores temporary environment values afterward. The local test is
skipped in ordinary test runs unless explicitly enabled by this runner. The service-role
key is used only for deleting known fixture accounts and checking cleanup; signup,
sign-in, profile changes, isolation checks and identity validation use public/student
credentials. Confirmation settings are asserted before accounts are created.

## Observed verification

- 40 tests passed across authenticate, routes-validation and retry-route suites.
- TypeScript check passed with no errors.
- 1 real local Auth/profile integration test passed, including two students, repeated
  login, profile preservation, cross-student isolation, real getUser validation and
  missing/invalid credentials. Teardown verified account/profile cleanup.
- No paid AI requests, no hosted database modifications, no Git push.

EXQ-96 and EXQ-97 are ready for code review within this local verification scope.
EXQ-98 subject services have not been implemented in this change.

## References

- https://supabase.com/docs/reference/javascript/auth-getuser
- https://supabase.com/docs/guides/auth/managing-user-data
