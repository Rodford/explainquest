begin;
alter table public.quests add unique (user_id,quest_date,topic_id);
alter table public.quests add unique (qualifying_attempt_id);

-- Only the trusted server may supply an identity or clock. The browser sends neither.
create function public.quest_timezone(p_user_id uuid) returns text
language sql stable security invoker set search_path='' as $$
  select coalesce((
    select z.name from public.users u join pg_catalog.pg_timezone_names z on z.name=u.timezone
    where u.id=p_user_id and (z.name='UTC' or z.name like '%/%')
      and z.name not like 'posix/%' and z.name not like 'right/%'
  ), 'UTC')
$$;

create function public.daily_quests(p_user_id uuid, p_at timestamptz default now())
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  zone_name text := public.quest_timezone(p_user_id);
  local_day date := (p_at at time zone zone_name)::date;
  total bigint;
  assignments jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('daily-quests:'||p_user_id::text,0));
  -- Freeze the first nonempty batch, even if a topic is later removed or added.
  if not exists (select from public.quests where user_id=p_user_id and quest_date=local_day) then
    insert into public.quests(user_id,topic_id,quest_date)
    select p_user_id,t.id,local_day from public.topics t
    where t.user_id=p_user_id
    order by md5(t.id::text || (local_day-date '2000-01-01')::text),t.id
    limit 3 for key share
    on conflict (user_id,quest_date,topic_id) do nothing;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',q.id,'topicId',t.id,'title',t.title,'status',q.status
  ) order by t.title,q.id),'[]'::jsonb) into assignments
  from public.quests q join public.topics t on (t.id,t.user_id)=(q.topic_id,q.user_id)
  where q.user_id=p_user_id and q.quest_date=local_day and q.status<>'cancelled';
  select coalesce((select xp_total from public.user_progress where user_id=p_user_id),0) into total;
  return jsonb_build_object('date',local_day,'timezone',zone_name,'quests',assignments,
    'xp',total,'level',1+total/100,'levelSize',100);
end;
$$;
revoke all on function public.quest_timezone(uuid),public.daily_quests(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.quest_timezone(uuid),public.daily_quests(uuid,timestamptz) to service_role;
commit;
