begin;

-- Full-topic attempts and their consumers remain unchanged. A focused score
-- must never enter the full-topic review queue, comparison or reward triggers.
create table public.focused_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  topic_id uuid not null,
  source_attempt_id uuid not null,
  mode text not null default 'gap-focused' check (mode = 'gap-focused'),
  selected_indexes integer[] not null check (cardinality(selected_indexes) between 1 and 20),
  request_key uuid not null,
  explanation text not null check (length(btrim(explanation)) between 1 and 10000),
  status text not null default 'processing' check (status in ('processing','completed','failed')),
  evaluation_token uuid not null default gen_random_uuid(),
  evaluation jsonb,
  metadata jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, request_key),
  foreign key (source_attempt_id, topic_id, user_id)
    references public.attempts(id, topic_id, user_id) on delete cascade,
  check ((status='completed' and evaluation is not null and metadata is not null)
      or (status<>'completed' and evaluation is null and metadata is null))
);
create index focused_attempts_source_idx on public.focused_attempts(source_attempt_id, topic_id, user_id);
alter table public.focused_attempts enable row level security;
revoke all on public.focused_attempts from public, anon, authenticated, service_role;
grant select (id,user_id,topic_id,source_attempt_id,mode,selected_indexes,explanation,status,evaluation,created_at)
  on public.focused_attempts to authenticated;
create policy read_own_focused on public.focused_attempts for select to authenticated
  using (user_id=(select auth.uid()));
grant select, insert, update(status,evaluation,metadata) on public.focused_attempts to service_role;

-- A terminal row cannot be regraded by a later worker or a direct update.
create function public.protect_focused_result() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if old.status<>'processing' or new.status not in ('completed','failed') or
     (to_jsonb(new) - array['status','evaluation','metadata']) is distinct from
     (to_jsonb(old) - array['status','evaluation','metadata']) then
    raise exception 'Focused attempts are immutable' using errcode='23514';
  end if;
  return new;
end;$$;
revoke all on function public.protect_focused_result() from public,anon,authenticated;
create trigger protect_focused_result before update on public.focused_attempts
  for each row execute function public.protect_focused_result();

-- The original reserve_attempt already takes the same per-user transaction
-- lock. This guard also covers direct full-topic inserts by a trusted writer.
create function public.guard_full_topic_key() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('evaluation-user:'||new.user_id::text,0));
  if exists(select 1 from public.focused_attempts
            where user_id=new.user_id and request_key=new.request_key) then
    raise exception 'Request key payload conflict' using errcode='23505';
  end if;
  if new.request_payload ? 'practice' and
     new.request_payload->'practice' is distinct from
       '{"mode":"full-topic","sourceAttemptId":null,"selectedCriterionIndexes":[]}'::jsonb then
    raise exception 'Invalid full-topic scope' using errcode='23514';
  end if;
  return new;
end;$$;
create trigger guard_full_topic_key before insert on public.attempts
  for each row execute function public.guard_full_topic_key();

create function public.reserve_focused_attempt(
  p_user_id uuid, p_topic_id uuid, p_request_key uuid, p_source_id uuid,
  p_indexes integer[], p_explanation text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  saved public.focused_attempts;
  criteria jsonb;
  chosen integer[];
  i integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('evaluation-user:'||p_user_id::text,0));
  if coalesce(cardinality(p_indexes),0) not between 1 and 20
     or array_ndims(p_indexes)<>1 then
    raise exception 'Invalid selection' using errcode='23514';
  end if;
  select array_agg(distinct n order by n) into chosen from unnest(p_indexes) as t(n);
  if cardinality(chosen)<>cardinality(p_indexes) or array_position(chosen,null) is not null
     or chosen[1]<0 or chosen[cardinality(chosen)]>19 then
    raise exception 'Invalid selection' using errcode='23514';
  end if;
  if exists(select 1 from public.attempts where user_id=p_user_id and request_key=p_request_key) then
    raise exception 'Request key payload conflict' using errcode='23505';
  end if;
  select * into saved from public.focused_attempts
    where user_id=p_user_id and request_key=p_request_key;
  if found then
    if (saved.topic_id,saved.source_attempt_id,saved.selected_indexes,saved.explanation)
       is distinct from (p_topic_id,p_source_id,chosen,p_explanation) then
      raise exception 'Request key payload conflict' using errcode='23505';
    end if;
    return jsonb_build_object('created',false,'id',saved.id,'status',saved.status);
  end if;

  select e.criterion_results into criteria from public.attempts a
    join public.evaluations e on e.attempt_id=a.id and e.user_id=a.user_id
    where a.id=p_source_id and a.topic_id=p_topic_id and a.user_id=p_user_id
      and a.status='completed' and not e.needs_more_context;
  if not found then
    raise exception 'Source unavailable' using errcode='23503';
  end if;
  foreach i in array chosen loop
    if coalesce(criteria->i->>'status','') not in ('partial','incorrect','missing')
       or coalesce(btrim(criteria->i->>'concept'),'')='' then
      raise exception 'Invalid selection' using errcode='23514';
    end if;
  end loop;
  perform public.consume_evaluation_quota(p_user_id);
  insert into public.focused_attempts(user_id,topic_id,source_attempt_id,
    selected_indexes,request_key,explanation)
  values(p_user_id,p_topic_id,p_source_id,chosen,p_request_key,p_explanation)
  returning * into saved;
  return jsonb_build_object('created',true,'id',saved.id,'status',saved.status,
    'token',saved.evaluation_token);
end;$$;

-- Only the reservation winner can finish. A failed attempt is retained.
create function public.finish_focused_attempt(
  p_user_id uuid, p_id uuid, p_token uuid, p_evaluation jsonb, p_metadata jsonb
) returns void language plpgsql security invoker set search_path='' as $$
declare
  a public.focused_attempts;
  criteria jsonb;
  results jsonb;
  item jsonb;
  pos integer;
  half_points integer := 0;
begin
  select * into a from public.focused_attempts where id=p_id and user_id=p_user_id for update;
  if not found or a.evaluation_token is distinct from p_token or a.status<>'processing' then
    raise exception 'Inactive focused worker' using errcode='55000';
  end if;
  if p_evaluation is null and p_metadata is null then
    update public.focused_attempts set status='failed' where id=a.id;
    return;
  end if;
  results:=p_metadata->'criterionResults';
  if jsonb_typeof(results) is distinct from 'array'
    or p_evaluation->'needsMoreContext' is distinct from 'false'::jsonb
    or p_metadata->>'rubricVersion' is distinct from 'gap-focused-equal-weight-v1' then
    raise exception 'Invalid focused result' using errcode='23514';
  end if;
  if jsonb_array_length(results)<>cardinality(a.selected_indexes) then
    raise exception 'Incomplete focused result' using errcode='23514';
  end if;
  select criterion_results into strict criteria from public.evaluations
    where attempt_id=a.source_attempt_id and user_id=a.user_id;
  for pos in 1..cardinality(a.selected_indexes) loop
    item:=results->(pos-1);
    if item->>'concept' is distinct from btrim(criteria->(a.selected_indexes[pos])->>'concept')
       or coalesce(item->>'status','') not in ('correct','partial','missing','incorrect') then
      raise exception 'Mismatched focused result' using errcode='23514';
    end if;
    half_points:=half_points+case item->>'status' when 'correct' then 2 when 'partial' then 1 else 0 end;
  end loop;
  if p_evaluation->'matchScore' is distinct from
     to_jsonb(round(50.0*half_points/cardinality(a.selected_indexes))) then
    raise exception 'Focused score mismatch' using errcode='23514';
  end if;
  update public.focused_attempts set status='completed',evaluation=p_evaluation,
    metadata=p_metadata where id=a.id;
end;$$;

revoke all on function public.guard_full_topic_key(),
  public.reserve_focused_attempt(uuid,uuid,uuid,uuid,integer[],text),
  public.finish_focused_attempt(uuid,uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.guard_full_topic_key(),
  public.reserve_focused_attempt(uuid,uuid,uuid,uuid,integer[],text),
  public.finish_focused_attempt(uuid,uuid,uuid,jsonb,jsonb) to service_role;
commit;
