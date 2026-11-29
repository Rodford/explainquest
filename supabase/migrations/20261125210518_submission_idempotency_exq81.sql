begin;
create function public.reserve_attempt(p_user_id uuid,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.attempts; t public.topics; note text;
begin
  -- Serialize only this user's key. Hash collisions merely serialize unrelated keys.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text || ':' || (p_payload->>'requestKey')::uuid::text,0));
  select * into a from public.attempts where user_id=p_user_id and request_key=(p_payload->>'requestKey')::uuid;
  if found then
    if a.request_payload is distinct from p_payload then
      raise exception 'Request key payload conflict' using errcode='23505';
    end if;
    return jsonb_build_object('created',false,'attempt',jsonb_build_object('id',a.id,'status',a.status));
  end if;
  select * into t from public.topics where id=(p_payload->>'topicId')::uuid and user_id=p_user_id;
  if not found then raise exception 'Topic not found' using errcode='23503'; end if;
  if p_payload->>'priorAttemptId' is not null and not exists(
    select 1 from public.attempts where id=(p_payload->>'priorAttemptId')::uuid and user_id=p_user_id and topic_id=t.id
  ) then raise exception 'Prior attempt not found' using errcode='23503'; end if;
  select content into note from public.reference_notes where topic_id=t.id and user_id=p_user_id;
  insert into public.attempts(user_id,topic_id,explanation_text,difficulty,prior_attempt_id,topic_title_snapshot,reference_notes_snapshot,status,request_key,request_payload)
  values(p_user_id,t.id,p_payload->>'explanation',p_payload->>'difficulty',(p_payload->>'priorAttemptId')::uuid,t.title,coalesce(note,''),'processing',(p_payload->>'requestKey')::uuid,p_payload)
  returning * into a;
  return jsonb_build_object('created',true,'attempt',jsonb_build_object('id',a.id,'status',a.status));
end;
$$;
revoke all on function public.reserve_attempt(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_attempt(uuid,jsonb) to service_role;

create function public.complete_attempt(p_attempt_id uuid,p_result jsonb,p_model text)
returns void language plpgsql security invoker set search_path='' as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id=p_attempt_id for update;
  if not found then raise exception 'Attempt not found' using errcode='23503'; end if;
  if a.status='completed' then return; end if;
  if a.status <> 'processing' then raise exception 'Attempt not processing' using errcode='55000'; end if;
  insert into public.evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version)
  values(a.user_id,a.id,p_result->'strengths',p_result->'gaps',p_result->>'summary',p_result->>'followUpQuestion',(p_result->>'matchScore')::integer,(p_result->>'needsMoreContext')::boolean,'foundation-v1','[]'::jsonb,p_model,'foundation-v1');
  update public.attempts set status='completed' where id=a.id;
end;
$$;
revoke all on function public.complete_attempt(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.complete_attempt(uuid,jsonb,text) to service_role;
commit;
