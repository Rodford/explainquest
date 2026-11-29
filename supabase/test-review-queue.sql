-- EXQ-31 correctness + indexed dataset benchmark; generated fixtures ALWAYS roll back.
-- Run as administrator. Authenticated role and claims exercise real RLS.
do $test$
declare
  ua uuid:=gen_random_uuid(); ub uuid:=gen_random_uuid(); sa uuid; sb uuid;
  tid uuid; aid uuid; prev uuid; item jsonb; entry jsonb; n integer; denied boolean; first_title text;
  names text[]; checks text[]:=array[]::text[]; samples jsonb:='[]'; plan jsonb; i integer;
  expected text[]:=array['both_low_and_stale','boundary_no_attempt','failed_after_low','fresh_low','old_no_attempt','stale_high','stale_ungraded'];
  before_counts jsonb; after_counts jsonb;
begin
  select jsonb_build_array((select count(*) from auth.users),(select count(*) from public.users),
    (select count(*) from public.subjects),(select count(*) from public.topics),
    (select count(*) from public.attempts),(select count(*) from public.evaluations)) into before_counts;
  begin
    insert into auth.users(id) values(ua),(ub);
    insert into public.subjects(user_id,name) values(ua,'EXQ31 A') returning id into sa;
    insert into public.subjects(user_id,name) values(ub,'EXQ31 B') returning id into sb;
    for item in select value from jsonb_array_elements('[
      {"name":"new_no_attempt","age":4,"attempts":[]},
      {"name":"boundary_no_attempt","age":5,"attempts":[]},
      {"name":"old_no_attempt","age":6,"attempts":[]},
      {"name":"fresh_high","age":8,"attempts":[{"days":1,"score":70,"status":"completed"}]},
      {"name":"fresh_low","age":8,"attempts":[{"days":1,"score":69,"status":"completed"}]},
      {"name":"stale_high","age":8,"attempts":[{"days":5,"score":100,"status":"completed"}]},
      {"name":"recent_failed","age":8,"attempts":[{"days":1,"score":null,"status":"failed"}]},
      {"name":"stale_ungraded","age":8,"attempts":[{"days":6,"score":null,"status":"pending"}]},
      {"name":"revised_improved","age":8,"attempts":[{"days":3,"score":40,"status":"completed"},{"days":1,"score":100,"status":"completed"}]},
      {"name":"failed_after_low","age":8,"attempts":[{"days":3,"score":40,"status":"completed"},{"days":1,"score":null,"status":"failed"}]},
      {"name":"pending_after_high","age":8,"attempts":[{"days":3,"score":90,"status":"completed"},{"days":1,"score":null,"status":"processing"}]},
      {"name":"late_old_feedback","age":8,"attempts":[{"days":3,"score":40,"status":"completed","feedbackDays":0},{"days":1,"score":90,"status":"completed","feedbackDays":1}]},
      {"name":"both_low_and_stale","age":8,"attempts":[{"days":6,"score":20,"status":"completed"}]}
    ]'::jsonb) loop
      insert into public.topics(user_id,subject_id,title,created_at)
        values(ua,sa,item->>'name',now()-make_interval(days=>(item->>'age')::int)) returning id into tid;
      prev:=null;
      for entry in select value from jsonb_array_elements(item->'attempts') loop
        insert into public.attempts(user_id,topic_id,explanation_text,difficulty,prior_attempt_id,topic_title_snapshot,status,request_key,request_payload,created_at)
          values(ua,tid,'Fixture explanation','beginner',prev,item->>'name',entry->>'status',gen_random_uuid(),'{}',now()-make_interval(days=>(entry->>'days')::int)) returning id into aid;
        prev:=aid;
        if entry->>'score' is not null then
          insert into public.evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version,created_at)
            values(ua,aid,'[]','[]','Fixture','Fixture?',(entry->>'score')::int,false,'fixture','[]','fixture','fixture',now()-make_interval(days=>coalesce((entry->>'feedbackDays')::int,0)));
        end if;
      end loop;
    end loop;
    insert into public.topics(user_id,subject_id,title,created_at) values(ub,sb,'Other student overdue',now()-interval '10 days');
    perform set_config('request.jwt.claim.sub',ua::text,true);
    set local role authenticated;
    select array_agg(topic_title order by topic_title) into names from public.get_review_queue();
    if names is distinct from expected then raise exception 'Incorrect queue: %',names; end if;
    checks:=array_append(checks,'Exact expected set across 13 scenarios: fresh, overdue, 69/70 score boundary, failed/pending attempts, revision improvement and late feedback');
    select count(*) into n from public.review_queue where topic_title='boundary_no_attempt' and is_stale and not has_low_score and latest_score is null;
    if n<>1 then raise exception 'Five-day boundary or unattempted state wrong'; end if;
    checks:=array_append(checks,'Exactly five elapsed days is due; unattempted topics have nullable score and attempt IDs');
    select count(*) into n from public.review_queue where topic_title='both_low_and_stale' and is_stale and has_low_score;
    if n<>1 then raise exception 'Combined reasons missing or duplicate'; end if;
    checks:=array_append(checks,'Low-and-stale topic returns once with both reason flags');
    select topic_title into first_title from public.get_review_queue(1);
    if first_title <> 'both_low_and_stale' then raise exception 'Priority/limit incorrect: %',first_title; end if;
    select count(*) into n from public.get_review_queue(0);
    if n<>1 then raise exception 'Lower limit clamp incorrect'; end if;
    checks:=array_append(checks,'Low scores sort first, oldest activity first; lower limit clamps to one');
    if exists(select 1 from public.review_queue where user_id<>ua) then raise exception 'Direct view leaks another owner'; end if;
    perform set_config('request.jwt.claim.sub',ub::text,true);
    select count(*) into n from public.get_review_queue() where topic_title='Other student overdue';
    if n<>1 or (select count(*) from public.get_review_queue())<>1 then raise exception 'Student B queue isolation failed'; end if;
    checks:=array_append(checks,'View and RPC respect caller ownership for both student identities');
    perform set_config('request.jwt.claim.sub','',true);
    if exists(select 1 from public.get_review_queue()) then raise exception 'Missing identity returned records'; end if;
    reset role;
    set local role anon;
    denied:=false;
    begin perform * from public.get_review_queue(); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'Anonymous RPC allowed'; end if;
    denied:=false;
    begin perform * from public.review_queue; exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'Anonymous view allowed'; end if;
    reset role;
    checks:=array_append(checks,'Missing identity yields no records; anonymous view and RPC denied');
    raise exception using errcode='ZX031',message='Roll back functional fixtures';
  exception when sqlstate 'ZX031' then null;
  end;
  begin
    insert into auth.users(id) values(ua),(ub);
    insert into public.subjects(user_id,name) values(ua,'EXQ31 benchmark A') returning id into sa;
    insert into public.subjects(user_id,name) values(ub,'EXQ31 benchmark B') returning id into sb;
    insert into public.topics(user_id,subject_id,title,created_at)
      select case when g<=1000 then ua else ub end,case when g<=1000 then sa else sb end,
        g::text,now()-interval '20 days' from generate_series(1,2000) g;
    insert into public.attempts(user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,status,request_key,request_payload,created_at)
      select t.user_id,t.id,'Benchmark explanation','beginner',t.title,'completed',gen_random_uuid(),'{}',now()-make_interval(days=>g)
      from public.topics t cross join generate_series(1,10) g where t.user_id in (ua,ub);
    insert into public.evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version)
      select a.user_id,a.id,'[]','[]','Fixture','Fixture?',case when (a.topic_title_snapshot::int % 2)=0 then 50 else 95 end,false,'fixture','[]','fixture','fixture'
      from public.attempts a where a.user_id in (ua,ub);
    perform set_config('request.jwt.claim.sub',ua::text,true);
    set local role authenticated;
    for i in 1..5 loop
      execute 'explain (analyze, buffers, format json) select * from public.get_review_queue()' into plan;
      samples:=samples||jsonb_build_array(jsonb_build_object('run',i,'planning_ms',plan->0->'Planning Time','execution_ms',plan->0->'Execution Time','plan',plan));
    end loop;
    select count(*) into n from public.get_review_queue();
    if n<>100 then raise exception 'Default page size incorrect'; end if;
    select count(*) into n from public.get_review_queue(10000);
    if n<>500 then raise exception 'Upper page size clamp incorrect'; end if;
    select count(*) into n from public.review_queue;
    if n<>500 then raise exception 'Benchmark expected exactly 500 eligible own topics'; end if;
    reset role;
    checks:=array_append(checks,'Indexed benchmark: 2000 topics, 20000 attempts and evaluations; default page 100 and upper cap 500 verified');
    raise exception using errcode='ZX031',message='Roll back benchmark fixtures';
  exception when sqlstate 'ZX031' then null;
  end;
  select jsonb_build_array((select count(*) from auth.users),(select count(*) from public.users),
    (select count(*) from public.subjects),(select count(*) from public.topics),
    (select count(*) from public.attempts),(select count(*) from public.evaluations)) into after_counts;
  if before_counts<>after_counts or exists(select 1 from auth.users where id in (ua,ub)) then raise exception 'Fixture cleanup failed'; end if;
  checks:=array_append(checks,'All test and benchmark fixtures rolled back; original row counts preserved');
  perform set_config('explainquest.exq31_test_result',jsonb_build_object('status','PASS','checks',checks,'samples',samples,
    'before_counts',before_counts,'after_counts',after_counts,
    'all_runs_under_100ms',(select bool_and((s->>'execution_ms')::numeric+(s->>'planning_ms')::numeric<100) from jsonb_array_elements(samples) s),
    'dataset',jsonb_build_object('students',2,'topics',2000,'attempts',20000,'evaluations',20000,'topics_per_student',1000,'result_page',100))::text,false);
end;
$test$;
select current_setting('explainquest.exq31_test_result')::jsonb as exq31_result;
