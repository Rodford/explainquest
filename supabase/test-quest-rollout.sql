begin;
do $verify$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 ta uuid:=gen_random_uuid(); tb uuid:=gen_random_uuid();
 q jsonb; qb jsonb; r jsonb; r2 jsonb; payload jsonb; feedback jsonb;
 n integer;
begin
 insert into auth.users(id) values(a),(b);
 insert into public.subjects(id,user_id,name) values(a,a,'Rollout verification'),(b,b,'Other owner');
 insert into public.topics(id,user_id,subject_id,title) values(ta,a,a,'Verification topic'),(tb,b,b,'Other topic');
 q:=public.daily_quests(a)->'quests'->0;
 qb:=public.daily_quests(b)->'quests'->0;
 if q is null or qb is null then raise exception 'Missing assignments'; end if;
 if public.daily_quests(a)->'quests'->0 <> q then raise exception 'Unstable assignments'; end if;
 payload:=jsonb_build_object('topicId',ta,'requestKey',gen_random_uuid(),'questId',q->>'id','difficulty','beginner','explanation','Loops repeat until their exit condition is met.');
 begin
  perform public.reserve_attempt(a,payload || jsonb_build_object('questId',qb->>'id'));
  raise exception 'Foreign quest accepted';
 exception when foreign_key_violation then null;
 end;
 r:=public.reserve_attempt(a,payload)->'attempt';
 r2:=public.reserve_attempt(a,payload || jsonb_build_object('requestKey',gen_random_uuid()))->'attempt';
 feedback:=jsonb_build_object('strengths',jsonb_build_array(),'gaps',jsonb_build_array(),'summary','Verification','followUpQuestion','When does the loop stop?','matchScore',75,'needsMoreContext',false);
 perform public.complete_attempt((r->>'id')::uuid,feedback,'offline-rollout-fixture',(r->>'token')::uuid);
 perform public.complete_attempt((r2->>'id')::uuid,feedback,'offline-rollout-fixture',(r2->>'token')::uuid);
 if (select count(*) from public.xp_events where user_id=a)<>1 or (select xp_total from public.user_progress where user_id=a)<>50 then raise exception 'One-time reward failed'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 execute 'set local role authenticated';
 if (select count(*) from public.quests where user_id=b)<>0 then raise exception 'Cross-owner quest read'; end if;
 if (select count(*) from public.quests where user_id=a)<>1 then raise exception 'Owner quest read failed'; end if;
 begin
  update public.user_progress set xp_total=999 where user_id=a;
  raise exception 'Client reward update permitted';
 exception when insufficient_privilege then null;
 end;
 begin
  delete from public.xp_events where user_id=a;
  raise exception 'Client reward delete permitted';
 exception when insufficient_privilege then null;
 end;
 execute 'reset role';
 if has_table_privilege('anon','public.quests','SELECT') then raise exception 'Anonymous quest access'; end if;
 if has_table_privilege('authenticated','public.topics','DELETE') then raise exception 'Browser topic delete permitted'; end if;
 delete from public.topics where id=ta and user_id=a;
 if (select xp_total from public.user_progress where user_id=a)<>50 or (select count(*) from public.xp_events where user_id=a)<>1 then raise exception 'Reward lost on delete'; end if;
 if not exists(select 1 from public.quests where id=(q->>'id')::uuid and topic_id is null and status='completed') then raise exception 'Completed quest lost'; end if;
 if not exists(select 1 from public.topics where id=tb and user_id=b) then raise exception 'Other owner affected'; end if;
end $verify$;
select 'PASS' as status, 'Assignments, ownership, denied client reward writes, one-time 50 XP and deletion retention' as checks, 'ROLLBACK follows; no fixtures retained' as cleanup;
rollback;
