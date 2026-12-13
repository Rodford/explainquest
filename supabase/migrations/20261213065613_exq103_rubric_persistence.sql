begin;
create table public.evaluation_rubrics (
 user_id uuid not null,
 topic_id uuid not null,
 rubric_key text not null check (rubric_key ~ '^[a-f0-9]{64}$'),
 rubric jsonb not null check (jsonb_typeof(rubric) = 'object'),
 created_at timestamptz not null default now(),
 primary key(user_id,topic_id,rubric_key),
 foreign key(topic_id,user_id) references public.topics(id,user_id) on delete cascade
);
alter table public.evaluation_rubrics enable row level security;
revoke all on public.evaluation_rubrics from public,anon,authenticated;
grant select,insert,delete on public.evaluation_rubrics to service_role;

create function public.put_evaluation_rubric(p_user_id uuid,p_topic_id uuid,p_key text,p_rubric jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare saved jsonb;
begin
 insert into public.evaluation_rubrics(user_id,topic_id,rubric_key,rubric)
 values(p_user_id,p_topic_id,p_key,p_rubric) on conflict do nothing;
 select rubric into strict saved from public.evaluation_rubrics
 where user_id=p_user_id and topic_id=p_topic_id and rubric_key=p_key;
 return saved;
end;$$;
revoke all on function public.put_evaluation_rubric(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.put_evaluation_rubric(uuid,uuid,text,jsonb) to service_role;
create or replace function public.complete_attempt(p_attempt_id uuid,p_result jsonb,p_model text,p_token uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare a public.attempts; metadata jsonb;
begin
  select * into a from public.attempts where id=p_attempt_id for update;
  if not found then raise exception 'Attempt not found' using errcode='23503'; end if;
  if a.evaluation_token is distinct from p_token then raise exception 'Stale evaluation worker' using errcode='55000'; end if;
  if a.status='completed' then return; end if;
  if a.status <> 'processing' then raise exception 'Attempt not processing' using errcode='55000'; end if;
  metadata := p_result->'persistence';
  if metadata is not null and (
    jsonb_typeof(metadata) is distinct from 'object'
    or jsonb_typeof(metadata->'criterionResults') is distinct from 'array'
    or jsonb_typeof(metadata->'rubricVersion') is distinct from 'string'
    or jsonb_typeof(metadata->'promptVersion') is distinct from 'string'
    or jsonb_typeof(metadata->'modelIdentifier') is distinct from 'string'
    or length(btrim(metadata->>'rubricVersion')) not between 1 and 200
    or length(btrim(metadata->>'promptVersion')) not between 1 and 200
    or length(btrim(metadata->>'modelIdentifier')) not between 1 and 200
  ) then raise exception 'Invalid evaluation persistence metadata' using errcode='23514'; end if;
  insert into public.evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version)
  values(a.user_id,a.id,p_result->'strengths',p_result->'gaps',p_result->>'summary',p_result->>'followUpQuestion',(p_result->>'matchScore')::integer,(p_result->>'needsMoreContext')::boolean,coalesce(metadata->>'rubricVersion','legacy-unversioned'),coalesce(metadata->'criterionResults','[]'::jsonb),coalesce(metadata->>'modelIdentifier',p_model),coalesce(metadata->>'promptVersion','legacy-unversioned'));
  update public.attempts set status='completed' where id=a.id;
end;
$$;
revoke all on function public.complete_attempt(uuid,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function public.complete_attempt(uuid,jsonb,text,uuid) to service_role;


commit;
