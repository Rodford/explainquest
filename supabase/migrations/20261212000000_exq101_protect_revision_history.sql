begin;

-- Retry may update status and worker tokens, never the saved submission.
create function public.protect_attempt_content()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (new.id, new.user_id, new.topic_id, new.explanation_text, new.difficulty,
      new.prior_attempt_id, new.request_key, new.request_payload, new.created_at)
     is distinct from
     (old.id, old.user_id, old.topic_id, old.explanation_text, old.difficulty,
      old.prior_attempt_id, old.request_key, old.request_payload, old.created_at)
  then
    raise exception 'Saved attempt content cannot be changed. Create a revision instead.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.protect_attempt_content() from public, anon, authenticated;
create trigger protect_attempt_content before update on public.attempts
for each row execute function public.protect_attempt_content();

-- Each revision receives its own evaluation; existing feedback is append-only.
-- DELETE is deliberately unaffected so topic/account cascades still work.
create function public.protect_evaluation_content()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
    raise exception 'Saved evaluation cannot be changed. Evaluate a new attempt instead.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.protect_evaluation_content() from public, anon, authenticated;
create trigger protect_evaluation_content before update on public.evaluations
for each row execute function public.protect_evaluation_content();

commit;
