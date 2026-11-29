-- LOCAL CANDIDATE: requires the reviewed EXQ-29 quest contract.
begin;
-- All topic deletion paths, including parent-subject cascades, preserve rewards.
-- Invoker rights: no privileged trigger bypass. Browser DELETE is revoked below.
create function public.detach_topic_quests() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 update public.quests set
  status=case when status='open' then 'cancelled' else status end,
  topic_id=null, qualifying_attempt_id=null
 where topic_id=old.id and user_id=old.user_id;
 return old;
end;
$$;
revoke all on function public.detach_topic_quests() from public,anon,authenticated;
grant execute on function public.detach_topic_quests() to service_role;
create trigger preserve_topic_rewards before delete on public.topics
for each row execute function public.detach_topic_quests();

-- Direct client deletion could bypass the confirmation flow or fail on protected
-- quest records. Server routes perform explicit authenticated ownership checks.
revoke delete on public.topics,public.subjects from authenticated;

create function public.topic_deletion_preview(p_user_id uuid,p_topic_id uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare t public.topics;
begin
 select * into t from public.topics where id=p_topic_id and user_id=p_user_id;
 if not found then raise exception 'Topic not found.' using errcode='PT404'; end if;
 return jsonb_build_object(
  'id',t.id,'title',t.title,
  'notes',(select count(*) from public.reference_notes where topic_id=t.id and user_id=p_user_id),
  'attempts',(select count(*) from public.attempts where topic_id=t.id and user_id=p_user_id),
  'evaluations',(select count(*) from public.evaluations e join public.attempts a on a.id=e.attempt_id where a.topic_id=t.id and a.user_id=p_user_id),
  'openQuests',(select count(*) from public.quests where topic_id=t.id and user_id=p_user_id and status='open'),
  'completedQuests',(select count(*) from public.quests where topic_id=t.id and user_id=p_user_id and status='completed'),
  'retainedXp',(select coalesce(sum(x.xp_amount),0) from public.xp_events x join public.quests q on q.id=x.quest_id where q.topic_id=t.id and q.user_id=p_user_id and q.status='completed')
 );
end;
$$;
create function public.delete_topic_confirmed(p_user_id uuid,p_topic_id uuid,p_expected_title text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare t public.topics; result jsonb;
begin
 -- Topic row lock serializes new FK-linked inserts and competing deletions.
 -- Quest completion integrations must lock topic first, then quest/attempt.
 select * into t from public.topics where id=p_topic_id and user_id=p_user_id for update;
 if not found then raise exception 'Topic not found.' using errcode='PT404'; end if;
 if p_expected_title is distinct from t.title then
  raise exception 'Topic name changed. Review the deletion details again.' using errcode='PT409';
 end if;
 result:=public.topic_deletion_preview(p_user_id,p_topic_id);
 delete from public.topics where id=p_topic_id and user_id=p_user_id;
 return result || jsonb_build_object('deleted',true);
end;
$$;
revoke all on function public.topic_deletion_preview(uuid,uuid),public.delete_topic_confirmed(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.topic_deletion_preview(uuid,uuid),public.delete_topic_confirmed(uuid,uuid,text) to service_role;
commit;

