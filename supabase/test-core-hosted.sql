-- EXQ-27 hosted database acceptance test. Run as project administrator.
-- All fixtures use generated IDs. No passwords, email delivery or provider calls.
-- The inner subtransaction ALWAYS rolls back; real records are never targeted.
-- Tests database Auth trigger behavior, NOT HTTP signup/login or the finished UI.
do $test$
declare
  ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid();
  sa uuid; sb uuid; ta uuid; tb uuid; ta2 uuid; original uuid; revision uuid; other_attempt uuid;
  rk uuid := gen_random_uuid(); n integer; denied boolean; t text; col record;
  checks text[] := array[]::text[];
begin
  begin
    foreach t in array array['users','subjects','topics','reference_notes','attempts','evaluations'] loop
      if not exists (select 1 from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=any(c.conkey)
        where c.conrelid=format('public.%I',t)::regclass and c.contype='p' and cardinality(c.conkey)=1
        and a.attname='id' and a.atttypid='uuid'::regtype) then raise exception 'Missing UUID primary key: %',t; end if;
      select count(*) into n from information_schema.columns where table_schema='public' and table_name=t
        and column_name in ('created_at','updated_at') and data_type='timestamp with time zone'
        and column_default='now()' and is_nullable='NO';
      if n<>2 then raise exception 'Timestamp defaults incorrect: %',t; end if;
      if not (select relrowsecurity from pg_class where oid=format('public.%I',t)::regclass) then raise exception 'RLS missing: %',t; end if;
    end loop;
    checks := array_append(checks,'Six UUID primary keys, twelve now() timestamp defaults, and RLS verified');

    insert into auth.users(id) values (ua),(ub);
    select count(*) into n from public.users where id in (ua,ub) and created_at=now() and updated_at=now();
    if n<>2 then raise exception 'Auth insert did not create matching profiles'; end if;
    checks := array_append(checks,'Hosted Auth insert trigger creates matching application profiles');

    insert into public.subjects(user_id,name) values (ua,'EXQ27 fixture A') returning id into sa;
    insert into public.subjects(user_id,name) values (ub,'EXQ27 fixture B') returning id into sb;
    insert into public.topics(user_id,subject_id,title) values (ua,sa,'Loops') returning id into ta;
    insert into public.topics(user_id,subject_id,title) values (ua,sa,'Recursion') returning id into ta2;
    insert into public.topics(user_id,subject_id,title) values (ub,sb,'Loops B') returning id into tb;
    insert into public.reference_notes(user_id,topic_id,content) values (ua,ta,'Stop when false.'),(ub,tb,'B notes');
    insert into public.attempts(user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,reference_notes_snapshot,request_key,request_payload)
      values (ua,ta,'A loop repeats.','beginner','Loops','Stop when false.',rk,'{}') returning id into original;
    insert into public.attempts(user_id,topic_id,explanation_text,difficulty,prior_attempt_id,topic_title_snapshot,reference_notes_snapshot,request_key,request_payload)
      values (ua,ta,'A loop repeats until its condition is false.','beginner',original,'Loops','Stop when false.',gen_random_uuid(),'{}') returning id into revision;
    insert into public.attempts(user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,request_key,request_payload)
      values (ub,tb,'B explanation.','beginner','Loops B',rk,'{}') returning id into other_attempt;
    insert into public.evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version)
      values (ua,original,'["Repetition"]','["Termination"]','Add the exit condition.','When does it end?',75,false,'fixture','[]','fixture','fixture'),
      (ua,revision,'["Repetition","Termination"]','[]','Both covered.','What if the condition never changes?',100,false,'fixture','[]','fixture','fixture'),
      (ub,other_attempt,'[]','[]','Fixture feedback.','Fixture question?',50,false,'fixture','[]','fixture','fixture');
    checks := array_append(checks,'Six-table write chain and linked revision succeed with generated UUIDs');

    denied := false;
    begin
      insert into public.attempts(user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,request_key,request_payload)
        values (ua,ta,'Duplicate','beginner','Loops',rk,'{}');
    exception when unique_violation then denied:=true; end;
    if not denied then raise exception 'Duplicate student/request key accepted'; end if;
    checks := array_append(checks,'Duplicate request key rejected for same student; allowed for different student');

    denied:=false;
    begin update public.evaluations set attempt_id=original where attempt_id=revision;
    exception when unique_violation then denied:=true; end;
    if not denied then raise exception 'Duplicate evaluation accepted'; end if;
    denied:=false;
    begin insert into public.reference_notes(user_id,topic_id) values (ua,ta);
    exception when unique_violation then denied:=true; end;
    if not denied then raise exception 'Duplicate notes accepted'; end if;
    checks := array_append(checks,'Only one evaluation per attempt and one notes row per topic');

    denied:=false;
    begin insert into public.topics(user_id,subject_id,title) values (ua,sb,'Wrong owner');
    exception when foreign_key_violation then denied:=true; end;
    if not denied then raise exception 'Cross-owner topic accepted'; end if;
    denied:=false;
    begin update public.evaluations set user_id=ub where attempt_id=original;
    exception when foreign_key_violation then denied:=true; end;
    if not denied then raise exception 'Cross-owner evaluation accepted'; end if;
    checks := array_append(checks,'Cross-owner subject/topic and attempt/evaluation relationships rejected');

    denied:=false;
    begin
      update public.attempts set prior_attempt_id=other_attempt where id=revision;
      set constraints all immediate;
    exception when foreign_key_violation then denied:=true; end;
    if not denied then raise exception 'Cross-owner revision accepted'; end if;
    denied:=false;
    begin
      update public.attempts set topic_id=ta2 where id=revision;
      set constraints all immediate;
    exception when foreign_key_violation then denied:=true; end;
    if not denied then raise exception 'Cross-topic revision accepted'; end if;
    checks := array_append(checks,'Revisions require the same student and topic as their original');

    denied:=false;
    begin update public.attempts set status='invalid' where id=original;
    exception when check_violation then denied:=true; end;
    if not denied then raise exception 'Invalid status accepted'; end if;
    denied:=false;
    begin update public.evaluations set match_score=101 where attempt_id=original;
    exception when check_violation then denied:=true; end;
    if not denied then raise exception 'Invalid score accepted'; end if;
    checks := array_append(checks,'Invalid attempt statuses and out-of-range scores rejected');

    perform set_config('request.jwt.claim.sub',ub::text,true);
    set local role authenticated;
    foreach t in array array['users','subjects','topics','reference_notes','attempts','evaluations'] loop
      execute format('select count(*) from public.%I where %I=$1',t,case when t='users' then 'id' else 'user_id' end) into n using ua;
      if n<>0 then raise exception 'Student B can read A records in %',t; end if;
    end loop;
    update public.topics set title='Unauthorized' where id=ta;
    get diagnostics n=row_count;
    if n<>0 then raise exception 'Cross-user topic edit succeeded'; end if;
    delete from public.topics where id=ta;
    get diagnostics n=row_count;
    if n<>0 then raise exception 'Cross-user topic deletion succeeded'; end if;
    reset role;
    checks := array_append(checks,'Authenticated student cannot read another student across six tables, or edit/delete their topic');

    perform set_config('request.jwt.claim.sub',ua::text,true);
    set local role authenticated;
    update public.users set display_name='Fixture A' where id=ua;
    get diagnostics n=row_count;
    if n<>1 then raise exception 'Own profile update failed'; end if;
    update public.topics set title='Updated own topic' where id=ta;
    get diagnostics n=row_count;
    if n<>1 then raise exception 'Own topic update failed'; end if;
    denied:=false;
    begin update public.attempts set explanation_text='Forged' where id=original;
    exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'Browser attempt write permitted'; end if;
    denied:=false;
    begin update public.evaluations set match_score=100 where attempt_id=original;
    exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'Browser evaluation write permitted'; end if;
    reset role;
    checks := array_append(checks,'Own profile/topic updates succeed; browser attempt/evaluation writes denied');

    set local role anon;
    foreach t in array array['users','subjects','topics','reference_notes','attempts','evaluations'] loop
      denied:=false;
      begin execute format('select count(*) from public.%I',t) into n;
      exception when insufficient_privilege then denied:=true; end;
      if not denied then raise exception 'Anonymous read allowed: %',t; end if;
    end loop;
    reset role;
    checks := array_append(checks,'Anonymous access denied for all six core tables');

    update public.reference_notes set content='Changed after submission' where topic_id=ta;
    if not exists(select 1 from public.attempts where id=original and explanation_text='A loop repeats.' and reference_notes_snapshot='Stop when false.') then
      raise exception 'Saved original or notes snapshot changed'; end if;
    update public.attempts set status='failed' where id=original;
    if not exists(select 1 from public.attempts where id=original and status='failed' and explanation_text='A loop repeats.') then
      raise exception 'Failed attempt lost original text'; end if;
    checks := array_append(checks,'Original explanation and notes snapshot preserved through revision, notes edit and failed status');

    update public.topics set updated_at='2000-01-01' where id=ta;
    if not exists(select 1 from public.topics where id=ta and updated_at=now()) then raise exception 'Update timestamp trigger failed'; end if;
    checks := array_append(checks,'Update trigger refreshes updated_at');

    denied:=false;
    begin delete from public.attempts where id=original; set constraints all immediate;
    exception when foreign_key_violation then denied:=true; end;
    if not denied then raise exception 'Original deleted leaving revision dangling'; end if;
    checks := array_append(checks,'Deleting original alone is rejected while its revision remains');

    perform set_config('request.jwt.claim.sub',ua::text,true);
    set local role authenticated;
    delete from public.topics where id=ta;
    reset role;
    set constraints all immediate;
    if exists(select 1 from public.reference_notes where topic_id=ta)
      or exists(select 1 from public.attempts where topic_id=ta)
      or exists(select 1 from public.evaluations where attempt_id in (original,revision)) then raise exception 'Topic cascade incomplete'; end if;
    if not exists(select 1 from public.topics where id=tb) then raise exception 'Unrelated student topic removed'; end if;
    checks := array_append(checks,'Own topic deletion cascades notes, original, revision and evaluations; other student remains');

    insert into public.attempts(user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,request_key,request_payload)
      values (ua,ta2,'Subject cascade fixture','beginner','Recursion',gen_random_uuid(),'{}') returning id into original;
    insert into public.evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version)
      values (ua,original,'[]','[]','Fixture','Fixture?',50,false,'fixture','[]','fixture','fixture');
    delete from public.subjects where id=sa;
    if exists(select 1 from public.topics where id=ta2) or exists(select 1 from public.attempts where id=original)
      or exists(select 1 from public.evaluations where attempt_id=original) then raise exception 'Subject cascade incomplete'; end if;
    checks := array_append(checks,'Subject deletion cascades its topic, attempt and evaluation');

    delete from auth.users where id=ub;
    foreach t in array array['users','subjects','topics','reference_notes','attempts','evaluations'] loop
      execute format('select count(*) from public.%I where %I=$1',t,case when t='users' then 'id' else 'user_id' end) into n using ub;
      if n<>0 then raise exception 'Account cascade incomplete: %',t; end if;
    end loop;
    if not exists(select 1 from public.users where id=ua) then raise exception 'Other account removed'; end if;
    checks := array_append(checks,'Auth account deletion cascades all owned core records; other account remains');
    raise exception using errcode='ZX001',message='Intentional rollback of all EXQ27 test fixtures';
  exception when sqlstate 'ZX001' then null;
  end;
  -- PL/pgSQL variables survive the subtransaction rollback; database writes do not.
  if exists(select 1 from auth.users where id in (ua,ub)) or exists(select 1 from public.users where id in (ua,ub)) then
    raise exception 'Fixture rollback failed'; end if;
  checks := array_append(checks,'All generated test records rolled back; no test accounts remain');
  perform set_config('explainquest.exq27_test_result',jsonb_build_object('status','PASS','check_count',cardinality(checks),'checks',checks,'fixture_cleanup','rolled back','scope','Hosted database; Auth HTTP signup and UI not exercised')::text,false);
end;
$test$;
select current_setting('explainquest.exq27_test_result')::jsonb as exq27_hosted_result;
