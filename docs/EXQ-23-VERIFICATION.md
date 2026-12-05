# EXQ-23 — Row-Level Security and Ownership Verification

## Status and scope

Local SQL verification passed: the existing 79 baseline checks plus 120 operation-matrix cases and five explicit RLS-enabled checks. This extends the existing EXQ-28 SQL test and uses its existing PowerShell runner; no new testing framework or product feature is introduced.

The required `feedback` records are implemented as `public.evaluations`. The matrix covers subjects, topics, attempts, evaluations, and reference notes. Baseline coverage of application profiles (`public.users`) is retained.

## Existing policy implementation

Policies are already defined in the committed migration `20261121003747_core_schema_exq27.sql`:

- RLS is enabled on each core table.
- `read_own` restricts authenticated SELECT to `auth.uid() = user_id` (profile rows use `id`).
- Subjects, topics, and reference notes grant authenticated INSERT, UPDATE, and DELETE with owner predicates; UPDATE includes both USING and WITH CHECK.
- Attempts and evaluations allow owner reads but deny client writes through table privileges. Their writes are server-managed.
- Anonymous clients have no core-table privileges.
- Composite foreign keys require parent relationships to belong to the same user.

No policy defect was found by this matrix, so no duplicate or replacement policy migration was added. The existing migration is reused. EXQ-22 provides the underlying schema and snapshot safeguard; final integration depends on that change being accepted.

## Access matrix

Each cell below is exercised with both fixture owners, A and B. The other-user cases run A against B and B against A. Anonymous checks target both owners.

| Table | Actor | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|---|
| subjects | Owner | Allow | Allow | Allow | Allow |
| subjects | Other student / anonymous | Deny | Deny | Deny | Deny |
| topics | Owner | Allow | Allow | Allow | Allow |
| topics | Other student / anonymous | Deny | Deny | Deny | Deny |
| reference_notes | Owner | Allow | Allow | Allow | Allow |
| reference_notes | Other student / anonymous | Deny | Deny | Deny | Deny |
| attempts | Owner | Allow | Deny | Deny | Deny |
| attempts | Other student / anonymous | Deny | Deny | Deny | Deny |
| evaluations (feedback) | Owner | Allow | Deny | Deny | Deny |
| evaluations (feedback) | Other student / anonymous | Deny | Deny | Deny | Deny |

Denied reads may return no rows or a permission error. Denied updates/deletes may affect zero rows or raise a permission error. Inserts must be rejected with a permission error; uniqueness/foreign-key errors are not accepted as proof of authorization denial.

## Test mechanics

- The existing Docker/psql runner connects as postgres to create isolated fixtures and inspect state.
- Access operations run only after `SET LOCAL ROLE authenticated` or `SET LOCAL ROLE anon`.
- Two generated Auth user records supply the simulated authenticated identities. Claims are explicitly set for each case; anonymous claims are cleared.
- Each case asserts the active role and `auth.uid()` and rejects roles with superuser or BYPASSRLS privileges. No service-role token is used for tested operations.
- UPDATE tests attempt actual value changes.
- Before and after every denied operation, administrator-side inspection compares all fixture rows across six core tables, including values and row presence. Denied writes must leave that state unchanged.
- Allowed owner writes must affect one row and change fixture state.
- Each successful matrix case is rolled back within a subtransaction so deletes do not invalidate later cases. The outer transaction rolls back all fixtures. Assertion failures are not swallowed.
- Explicit assertions verify RLS on all five matrix tables. The script asserts exactly 120 matrix cases were executed.

This tests database authorization with simulated authenticated claims, not HTTP login, JWT signature verification, frontend behavior, or a service-role backend's ownership checks. Administrator setup/inspection is separate from the restricted-role operations being tested.

## Reproduce

Prerequisite: local Supabase Docker stack running with the repository's migrations applied. No database reset is necessary to run this rollback-only test.

From the repository root in PowerShell:

```powershell
.\supabase\run-rls-tests.ps1
```

The default local container is `supabase_db_ExplainQuest`. For a differently named local container, pass `-ContainerName` to the same runner. The runner uses psql `ON_ERROR_STOP=1` and throws on a nonzero exit code.

Expected final summaries:

```text
ALL 79 RLS CHECKS PASSED
ALL 120 EXQ23 MATRIX CASES AND 5 RLS-ENABLED CHECKS PASSED
DO
ROLLBACK
All RLS security tests completed successfully.
```

The first 79-check summary is only the baseline; require the second summary and successful runner completion as well. Full local output is retained in [EXQ-23-test-output.txt](EXQ-23-test-output.txt).

## Review and delivery

Intended files: the modified `supabase/test-rls-exq28.sql`, this document, and the saved output. The existing runner and policies are reused unchanged. No hosted changes, commits, pushes, or PR changes are implied by these local results. Keep EXQ-23 In Progress until the evidence is reviewed and its PR is ready; do not add it to the open EXQ-22 PR inadvertently.

Reference: [Supabase Row Level Security documentation](https://supabase.com/docs/guides/database/postgres/row-level-security).
