begin;
-- Existing attempts_user_topic_date_idx supports the latest saved attempt.
-- This partial index supports the latest completed/evaluated attempt.
create index attempts_completed_topic_date_idx
  on public.attempts(user_id, topic_id, created_at desc, id desc)
  where status = 'completed';

create view public.review_queue with (security_invoker = true) as
select t.id as topic_id, t.user_id, t.subject_id, t.title as topic_title,
  t.created_at as topic_created_at,
  recent.id as latest_attempt_id, recent.created_at as last_attempt_at,
  scored.id as evaluated_attempt_id, scored.match_score as latest_score,
  scored.needs_more_context,
  coalesce(recent.created_at,t.created_at) as last_activity_at,
  coalesce(scored.match_score < 70,false) as has_low_score,
  coalesce(recent.created_at,t.created_at) <= now() - interval '5 days' as is_stale
from public.topics t
left join lateral (
  select a.id, a.created_at from public.attempts a
  where a.user_id=t.user_id and a.topic_id=t.id
  order by a.created_at desc,a.id desc limit 1
) recent on true
left join lateral (
  select a.id, e.match_score, e.needs_more_context from public.attempts a
  join public.evaluations e on e.attempt_id=a.id and e.user_id=a.user_id
  where a.user_id=t.user_id and a.topic_id=t.id and a.status='completed'
  order by a.created_at desc,a.id desc limit 1
) scored on true
where t.user_id=(select auth.uid())
  and (scored.match_score < 70 or coalesce(recent.created_at,t.created_at) <= now() - interval '5 days');

revoke all on public.review_queue from public,anon,authenticated;
grant select on public.review_queue to authenticated;

create function public.get_review_queue(p_limit integer default 100)
returns setof public.review_queue
language sql stable security invoker set search_path = '' as $$
  select * from public.review_queue
  order by has_low_score desc,last_activity_at asc,topic_id asc
  limit greatest(1,least(coalesce(p_limit,100),500));
$$;
revoke all on function public.get_review_queue(integer) from public,anon,authenticated;
grant execute on function public.get_review_queue(integer) to authenticated;
comment on view public.review_queue is 'EXQ-31: own topics with latest completed evaluation below 70 or >=5 elapsed days without an attempt. Latest score ordered by attempt time, not evaluation arrival.';
comment on function public.get_review_queue(integer) is 'Read-only, caller-scoped review queue. Default 100; clamps to 1..500. Low scores first, then oldest activity. New topics receive five days grace.';
commit;
