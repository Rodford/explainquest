begin;
-- request_payload is immutable and compared on idempotent replays by reserve_attempt.
create function public.validate_quest_attempt() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if not exists (
    select from public.quests q
    where q.id=(new.request_payload->>'questId')::uuid and q.user_id=new.user_id
      and q.topic_id=new.topic_id and q.status='open'
      and q.quest_date=(new.created_at at time zone public.quest_timezone(new.user_id))::date
  ) then
    raise exception 'Quest unavailable' using errcode='23503';
  end if;
  return new;
end;
$$;
create trigger check_quest_assignment before insert on public.attempts
for each row when (new.request_payload ? 'questId') execute function public.validate_quest_attempt();

-- Called inside complete_attempt after the evaluation insert. A retry keeps the
-- original reservation date. Only the winner of the open -> completed update pays.
create function public.reward_quest_attempt() returns trigger
language plpgsql security invoker set search_path='' as $$
declare reward public.quests;
begin
  -- complete_attempt already holds the attempt lock. Never wait on a
  -- concurrent topic deletion that may itself be waiting for that attempt.
  perform 1 from public.topics where id=new.topic_id and user_id=new.user_id for key share nowait;
  update public.quests q set status='completed', qualifying_attempt_id=new.id, completed_at=now()
  from public.evaluations e
  where q.id=(new.request_payload->>'questId')::uuid and q.user_id=new.user_id
    and q.topic_id=new.topic_id and q.status='open'
    and e.attempt_id=new.id and e.user_id=new.user_id
    and not e.needs_more_context and e.match_score >= q.required_match_score
  returning q.* into reward;
  if found then
    insert into public.xp_events(user_id,quest_id,xp_amount)
    values(new.user_id,reward.id,reward.xp_reward);
    insert into public.user_progress(user_id,xp_total) values(new.user_id,reward.xp_reward)
    on conflict (user_id) do update set xp_total=public.user_progress.xp_total+excluded.xp_total;
  end if;
  return new;
end;
$$;
create trigger credit_completed_quest after update of status on public.attempts
for each row when (new.status='completed' and old.status<>'completed' and new.request_payload ? 'questId')
execute function public.reward_quest_attempt();
revoke all on function public.validate_quest_attempt(),public.reward_quest_attempt() from public,anon,authenticated;
grant execute on function public.validate_quest_attempt(),public.reward_quest_attempt() to service_role;
commit;
