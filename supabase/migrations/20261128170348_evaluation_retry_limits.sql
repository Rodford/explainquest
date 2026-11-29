begin;
alter table public.attempts add column evaluation_token uuid not null default gen_random_uuid();
create table public.evaluation_limits (
 singleton boolean primary key default true check(singleton),
 per_minute integer not null default 5 check(per_minute between 1 and 1000),
 per_day integer not null default 50 check(per_day between 1 and 100000)
);
insert into public.evaluation_limits(singleton) values(true);
create table public.evaluation_usage (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.users(id) on delete cascade,
 started_at timestamptz not null default clock_timestamp()
);
create index evaluation_usage_user_date_idx on public.evaluation_usage(user_id,started_at);
create table public.evaluation_retries (
 user_id uuid not null references public.users(id) on delete cascade,
 retry_key uuid not null,
 attempt_id uuid not null,
 created_at timestamptz not null default now(),
 primary key(user_id,retry_key),
 foreign key(attempt_id,user_id) references public.attempts(id,user_id) on delete cascade
);
create index evaluation_retries_attempt_idx on public.evaluation_retries(attempt_id,user_id);
alter table public.evaluation_limits enable row level security;
alter table public.evaluation_usage enable row level security;
alter table public.evaluation_retries enable row level security;
revoke all on public.evaluation_limits,public.evaluation_usage,public.evaluation_retries from public,anon,authenticated;
grant all on public.evaluation_limits,public.evaluation_usage,public.evaluation_retries to service_role;

create function public.consume_evaluation_quota(p_user_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare lim public.evaluation_limits; stamp timestamptz; day_start timestamptz;
 minute_count bigint; day_count bigint; oldest timestamptz; wait_seconds integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('evaluation-user:'||p_user_id::text,0));
 stamp:=clock_timestamp();day_start:=date_trunc('day',stamp at time zone 'UTC') at time zone 'UTC';
 select * into strict lim from public.evaluation_limits where singleton;
 select count(*),min(started_at) into minute_count,oldest from public.evaluation_usage where user_id=p_user_id and started_at>stamp-interval '1 minute';
 select count(*) into day_count from public.evaluation_usage where user_id=p_user_id and started_at>=day_start;
 if day_count>=lim.per_day then
  wait_seconds:=greatest(1,ceil(extract(epoch from day_start+interval '1 day'-stamp))::integer);
  raise exception 'Daily evaluation limit reached.' using errcode='PT429',detail=wait_seconds::text;
 end if;
 if minute_count>=lim.per_minute then
  wait_seconds:=greatest(1,ceil(extract(epoch from oldest+interval '1 minute'-stamp))::integer);
  raise exception 'Please wait before requesting more feedback.' using errcode='PT429',detail=wait_seconds::text;
 end if;
 insert into public.evaluation_usage(user_id,started_at) values(p_user_id,stamp);
end;$$;
revoke all on function public.consume_evaluation_quota(uuid) from public,anon,authenticated;
grant execute on function public.consume_evaluation_quota(uuid) to service_role;
create or replace function public.reserve_attempt(p_user_id uuid,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.attempts; t public.topics; note text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('evaluation-user:'||p_user_id::text,0));
  -- Serialize only this user's key. Hash collisions merely serialize unrelated keys.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text || ':' || (p_payload->>'requestKey')::uuid::text,0));
  select * into a from public.attempts where user_id=p_user_id and request_key=(p_payload->>'requestKey')::uuid;
  if found then
    if a.request_payload is distinct from p_payload then
      raise exception 'Request key payload conflict' using errcode='23505';
    end if;
    return jsonb_build_object('created',false,'attempt',jsonb_build_object('id',a.id,'status',a.status,'token',a.evaluation_token));
  end if;
  select * into t from public.topics where id=(p_payload->>'topicId')::uuid and user_id=p_user_id;
  if not found then raise exception 'Topic not found' using errcode='23503'; end if;
  if p_payload->>'priorAttemptId' is not null and not exists(
    select 1 from public.attempts where id=(p_payload->>'priorAttemptId')::uuid and user_id=p_user_id and topic_id=t.id
  ) then raise exception 'Prior attempt not found' using errcode='23503'; end if;
  select content into note from public.reference_notes where topic_id=t.id and user_id=p_user_id;
  perform public.consume_evaluation_quota(p_user_id);
  insert into public.attempts(user_id,topic_id,explanation_text,difficulty,prior_attempt_id,topic_title_snapshot,reference_notes_snapshot,status,request_key,request_payload)
  values(p_user_id,t.id,p_payload->>'explanation',p_payload->>'difficulty',(p_payload->>'priorAttemptId')::uuid,t.title,coalesce(note,''),'processing',(p_payload->>'requestKey')::uuid,p_payload)
  returning * into a;
  return jsonb_build_object('created',true,'attempt',jsonb_build_object('id',a.id,'status',a.status,'token',a.evaluation_token));
end;
$$;
revoke all on function public.reserve_attempt(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_attempt(uuid,jsonb) to service_role;

drop function public.complete_attempt(uuid,jsonb,text);
create function public.complete_attempt(p_attempt_id uuid,p_result jsonb,p_model text,p_token uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id=p_attempt_id for update;
  if not found then raise exception 'Attempt not found' using errcode='23503'; end if;
  if a.evaluation_token is distinct from p_token then raise exception 'Stale evaluation worker' using errcode='55000'; end if;
  if a.status='completed' then return; end if;
  if a.status <> 'processing' then raise exception 'Attempt not processing' using errcode='55000'; end if;
  insert into public.evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version)
  values(a.user_id,a.id,p_result->'strengths',p_result->'gaps',p_result->>'summary',p_result->>'followUpQuestion',(p_result->>'matchScore')::integer,(p_result->>'needsMoreContext')::boolean,'foundation-v1','[]'::jsonb,p_model,'foundation-v1');
  update public.attempts set status='completed' where id=a.id;
end;
$$;
revoke all on function public.complete_attempt(uuid,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function public.complete_attempt(uuid,jsonb,text,uuid) to service_role;

create function public.reserve_evaluation_retry(p_user_id uuid,p_attempt_id uuid,p_retry_key uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.attempts; prior public.evaluation_retries;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('evaluation-user:'||p_user_id::text,0));
 select * into a from public.attempts where id=p_attempt_id and user_id=p_user_id for update;
 if not found then raise exception 'Attempt not found' using errcode='23503'; end if;
 select * into prior from public.evaluation_retries where user_id=p_user_id and retry_key=p_retry_key;
 if found then
  if prior.attempt_id<>p_attempt_id then raise exception 'Retry key already used' using errcode='23505'; end if;
  return jsonb_build_object('created',false,'attempt',jsonb_build_object('id',a.id,'status',a.status,'token',a.evaluation_token),'input',a.request_payload);
 end if;
 if a.status='completed' then
  return jsonb_build_object('created',false,'attempt',jsonb_build_object('id',a.id,'status',a.status,'token',a.evaluation_token),'input',a.request_payload);
 end if;
 if a.status<>'failed' then raise exception 'Evaluation is already active' using errcode='PT409'; end if;
 perform public.consume_evaluation_quota(p_user_id);
 insert into public.evaluation_retries(user_id,retry_key,attempt_id) values(p_user_id,p_retry_key,p_attempt_id);
 update public.attempts set status='processing',evaluation_token=gen_random_uuid() where id=a.id returning * into a;
 return jsonb_build_object('created',true,'attempt',jsonb_build_object('id',a.id,'status',a.status,'token',a.evaluation_token),'input',a.request_payload);
end;$$;
revoke all on function public.reserve_evaluation_retry(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_evaluation_retry(uuid,uuid,uuid) to service_role;

create function public.fail_evaluation(p_attempt_id uuid,p_token uuid)
returns void language sql security invoker set search_path='' as $$
 update public.attempts set status='failed'
 where id=p_attempt_id and evaluation_token=p_token and status='processing';
$$;
revoke all on function public.fail_evaluation(uuid,uuid) from public,anon,authenticated;
grant execute on function public.fail_evaluation(uuid,uuid) to service_role;
commit;
