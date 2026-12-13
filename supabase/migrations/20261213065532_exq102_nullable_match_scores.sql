begin;
alter table public.evaluations alter column match_score drop not null;
-- Existing historical rows are retained as recorded. Enforce the new contract
-- for inserts/updates without rewriting old feedback or blocking deployment.
alter table public.evaluations add constraint evaluations_context_score_check
check ((needs_more_context and match_score is null)
    or (not needs_more_context and match_score is not null and match_score between 0 and 100)) not valid;
comment on constraint evaluations_context_score_check on public.evaluations is
'New writes require null iff context is insufficient. Legacy rows are retained; validate after a separate reviewed data audit.';
commit;
