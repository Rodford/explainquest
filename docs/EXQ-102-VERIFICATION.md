# EXQ-102 — Nullable match scores

## Change

Migration `20261213065532_exq102_nullable_match_scores.sql` removes NOT NULL from evaluations.match_score and adds a context/score check for new writes:

- needs_more_context=true requires match_score=NULL.
- needs_more_context=false requires an integer score from 0 through 100, including legitimate zero.

Aric's existing validation already enforces this rule. The existing atomic completion function can now save an insufficient-context evaluation as completed instead of failing the attempt. Cached responses retain null. No UI layout changes are included.

## Historical data

The new check is NOT VALID so upgrading will not rewrite immutable historical feedback or fail because older evaluations used zero for insufficient context. It still rejects inconsistent new inserts/updates. The upgrade test proves that old rows remain unchanged and new writes enforce the rule.

Before validating this constraint on a hosted database, audit legacy inconsistencies with:

```sql
select id, attempt_id, match_score, needs_more_context
from public.evaluations
where (needs_more_context and match_score is not null)
   or (not needs_more_context and match_score is null);
```

Do not silently convert historical results. If rows exist, agree on a separate corrective migration with the team. Legacy inconsistent rows can still fail strict cached-response validation until corrected; this task does not hide that mismatch.

## Dependencies and verification

The existing review queue compares scores with 70; SQL null is not treated as zero or a low score. Its existing five-day staleness rule still applies independently. No review-queue change is needed. Existing history-client code already accepts number|null. Dustin should render insufficient context as unassessed, never as 0% or a failed student answer.

Tests cover null save/cache, legitimate 0/100 scores, invalid score/context combinations, atomic failure, production cached adapter readback, and upgrade with historical records. Fresh in-memory PostgreSQL migrations pass. See EXQ-103-VERIFICATION.md for shared commands and results.

No hosted migrations, local-stack resets, paid AI calls, commits, or pushes were performed.
