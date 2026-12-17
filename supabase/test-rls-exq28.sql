-- EXQ-28: Automated RLS and Multi-Tenant Isolation Tests
-- Uses the actual ExplainQuest core schema.
-- All test records are rolled back.

BEGIN;

DO $test$
DECLARE
    student_a UUID := gen_random_uuid();
    student_b UUID := gen_random_uuid();
    actor UUID;
    victim UUID;

    fixture_subject UUID;
    fixture_topic UUID;
    fixture_attempt UUID;

    victim_subject UUID;
    victim_topic UUID;
    victim_attempt UUID;

    own_id UUID;
    victim_id UUID;

    table_name TEXT;
    owner_column TEXT;
    update_clause TEXT;
    insert_sql TEXT;

    affected INTEGER;
    test_count INTEGER := 0;

BEGIN

    -- Create two independent student identities.
    INSERT INTO auth.users (id)
    VALUES (student_a), (student_b);

    -- Create fixtures for each student.
    FOREACH actor IN ARRAY ARRAY[student_a, student_b]
    LOOP
        INSERT INTO public.subjects (user_id, name)
        VALUES (actor, 'RLS Test Subject')
        RETURNING id INTO fixture_subject;

        INSERT INTO public.topics (
            user_id, subject_id, title
        )
        VALUES (
            actor, fixture_subject, 'RLS Test Topic'
        )
        RETURNING id INTO fixture_topic;

        INSERT INTO public.reference_notes (
            user_id, topic_id, content
        )
        VALUES (
            actor, fixture_topic, 'Private study notes'
        );

        INSERT INTO public.attempts (
            user_id,
            topic_id,
            explanation_text,
            difficulty,
            topic_title_snapshot,
            request_key,
            request_payload
        )
        VALUES (
            actor,
            fixture_topic,
            'Private student explanation',
            'beginner',
            'RLS Test Topic',
            gen_random_uuid(),
            '{}'
        )
        RETURNING id INTO fixture_attempt;

        INSERT INTO public.evaluations (
            user_id,
            attempt_id,
            strengths,
            gaps,
            feedback_text,
            follow_up_question,
            match_score,
            needs_more_context,
            rubric_version,
            criterion_results,
            model_identifier,
            prompt_version
        )
        VALUES (
            actor,
            fixture_attempt,
            '[]',
            '[]',
            'Private feedback',
            'Test question?',
            80,
            false,
            'test',
            '[]',
            'test',
            'test'
        );

        -- Spare topic and attempt for insertion tests.
        INSERT INTO public.topics (
            user_id, subject_id, title
        )
        VALUES (
            actor, fixture_subject, 'RLS Spare Topic'
        )
        RETURNING id INTO fixture_topic;

        INSERT INTO public.attempts (
            user_id, topic_id, explanation_text,
            difficulty, topic_title_snapshot,
            request_key, request_payload
        )
        VALUES (
            actor, fixture_topic, 'Spare explanation',
            'beginner', 'RLS Spare Topic',
            gen_random_uuid(), '{}'
        );

    END LOOP;

    RAISE NOTICE 'PASS: Two student fixtures created';
    test_count := test_count + 1;

    -- Test isolation in both directions.
    FOREACH actor IN ARRAY ARRAY[student_a, student_b]
    LOOP
        victim := CASE
            WHEN actor = student_a THEN student_b
            ELSE student_a
        END;

        SELECT id INTO victim_subject
        FROM public.subjects
        WHERE user_id = victim;

        SELECT id INTO victim_topic
        FROM public.topics
        WHERE user_id = victim
          AND title = 'RLS Spare Topic';

        SELECT id INTO victim_attempt
        FROM public.attempts
        WHERE user_id = victim
          AND topic_id = victim_topic;

        FOREACH table_name IN ARRAY ARRAY[
            'users',
            'subjects',
            'topics',
            'reference_notes',
            'attempts',
            'evaluations'
        ]
        LOOP
            owner_column := CASE
                WHEN table_name = 'users' THEN 'id'
                ELSE 'user_id'
            END;

            -- Obtain fixture IDs before changing roles.
            EXECUTE format(
                'SELECT id FROM public.%I
                 WHERE %I = $1 LIMIT 1',
                table_name, owner_column
            ) INTO own_id USING actor;

            EXECUTE format(
                'SELECT id FROM public.%I
                 WHERE %I = $1 LIMIT 1',
                table_name, owner_column
            ) INTO victim_id USING victim;

            IF own_id IS NULL OR victim_id IS NULL THEN
                RAISE EXCEPTION
                    'FAIL: Missing fixtures for %', table_name;
            END IF;

            PERFORM set_config(
                'request.jwt.claim.sub',
                actor::text,
                true
            );

            SET LOCAL ROLE authenticated;

            IF auth.uid() IS DISTINCT FROM actor THEN
                RAISE EXCEPTION
                    'FAIL: Incorrect authenticated identity';
            END IF;

            -- Test 1: Own record is visible.
            EXECUTE format(
                'SELECT count(*) FROM public.%I
                 WHERE id = $1',
                table_name
            ) INTO affected USING own_id;

            IF affected <> 1 THEN
                RAISE EXCEPTION
                    'FAIL: Cannot read own %', table_name;
            END IF;

            RAISE NOTICE 'PASS: Own read - %', table_name;
            test_count := test_count + 1;

            -- Test 2: Other student's record is invisible.
            EXECUTE format(
                'SELECT count(*) FROM public.%I
                 WHERE id = $1',
                table_name
            ) INTO affected USING victim_id;

            IF affected <> 0 THEN
                RAISE EXCEPTION
                    'FAIL: Cross-user read - %', table_name;
            END IF;

            RAISE NOTICE
                'PASS: Cross-user read blocked - %',
                table_name;
            test_count := test_count + 1;

            -- Choose an appropriate update column.
            update_clause := CASE table_name
                WHEN 'users' THEN
                    'display_name = display_name'
                WHEN 'subjects' THEN 'name = name'
                WHEN 'topics' THEN 'title = title'
                WHEN 'reference_notes' THEN
                    'content = content'
                WHEN 'attempts' THEN
                    'explanation_text = explanation_text'
                WHEN 'evaluations' THEN
                    'match_score = match_score'
            END;

            -- Test 3: Cross-user update must fail.
            BEGIN
                EXECUTE format(
                    'UPDATE public.%I SET %s WHERE id = $1',
                    table_name, update_clause
                ) USING victim_id;

                GET DIAGNOSTICS affected = ROW_COUNT;

                IF affected <> 0 THEN
                    RAISE EXCEPTION
                        'FAIL: Cross-user update - %',
                        table_name;
                END IF;

            EXCEPTION
                WHEN insufficient_privilege THEN NULL;
            END;

            RAISE NOTICE
                'PASS: Cross-user update blocked - %',
                table_name;
            test_count := test_count + 1;

            -- Test 4: Cross-user delete must fail.
            BEGIN
                EXECUTE format(
                    'DELETE FROM public.%I WHERE id = $1',
                    table_name
                ) USING victim_id;

                GET DIAGNOSTICS affected = ROW_COUNT;

                IF affected <> 0 THEN
                    RAISE EXCEPTION
                        'FAIL: Cross-user delete - %',
                        table_name;
                END IF;

            EXCEPTION
                WHEN insufficient_privilege THEN NULL;
            END;

            RAISE NOTICE
                'PASS: Cross-user delete blocked - %',
                table_name;
            test_count := test_count + 1;

            -- Test 5: Cross-user insert must fail.
            insert_sql := CASE table_name

                WHEN 'users' THEN
                    'INSERT INTO public.users(id)
                     VALUES ($1)'

                WHEN 'subjects' THEN
                    'INSERT INTO public.subjects(user_id,name)
                     VALUES ($1,''Unauthorized subject'')'

                WHEN 'topics' THEN
                    'INSERT INTO public.topics(
                        user_id,subject_id,title
                     )
                     VALUES ($1,$2,''Unauthorized topic'')'

                WHEN 'reference_notes' THEN
                    'INSERT INTO public.reference_notes(
                        user_id,topic_id,content
                     )
                     VALUES ($1,$3,''Unauthorized notes'')'

                WHEN 'attempts' THEN
                    'INSERT INTO public.attempts(
                        user_id,topic_id,explanation_text,
                        difficulty,topic_title_snapshot,
                        request_key,request_payload
                     )
                     VALUES (
                        $1,$3,''Forged attempt'',
                        ''beginner'',''Test'',
                        gen_random_uuid(),''{}''
                     )'

                WHEN 'evaluations' THEN
                    'INSERT INTO public.evaluations(
                        user_id,attempt_id,strengths,gaps,
                        feedback_text,follow_up_question,
                        match_score,needs_more_context,
                        rubric_version,criterion_results,
                        model_identifier,prompt_version
                     )
                     VALUES (
                        $1,$4,''[]'',''[]'',
                        ''Forged feedback'',''Test?'',
                        100,false,''test'',''[]'',
                        ''test'',''test''
                     )'
            END;

            BEGIN
                EXECUTE insert_sql USING
                    victim,
                    victim_subject,
                    victim_topic,
                    victim_attempt;

                RAISE EXCEPTION
                    'FAIL: Cross-user insert - %',
                    table_name;

            EXCEPTION
                WHEN insufficient_privilege THEN NULL;
            END;

            RAISE NOTICE
                'PASS: Cross-user insert blocked - %',
                table_name;
            test_count := test_count + 1;

            -- Test 6: Check own-record update permissions.
            IF table_name IN ('attempts', 'evaluations') THEN

                BEGIN
                    EXECUTE format(
                        'UPDATE public.%I SET %s WHERE id=$1',
                        table_name, update_clause
                    ) USING own_id;

                    RAISE EXCEPTION
                        'FAIL: Client can modify own %',
                        table_name;

                EXCEPTION
                    WHEN insufficient_privilege THEN NULL;
                END;

                RAISE NOTICE
                    'PASS: Server-only write enforced - %',
                    table_name;

            ELSE

                EXECUTE format(
                    'UPDATE public.%I SET %s WHERE id=$1',
                    table_name, update_clause
                ) USING own_id;

                GET DIAGNOSTICS affected = ROW_COUNT;

                IF affected <> 1 THEN
                    RAISE EXCEPTION
                        'FAIL: Own update - %', table_name;
                END IF;

                RAISE NOTICE
                    'PASS: Own update allowed - %',
                    table_name;

            END IF;

            test_count := test_count + 1;

            RESET ROLE;

        END LOOP;
    END LOOP;

    -- Test anonymous read restrictions.
    PERFORM set_config(
        'request.jwt.claim.sub', '', true
    );

    PERFORM set_config(
        'request.jwt.claims', '{}', true
    );

    SET LOCAL ROLE anon;

    FOREACH table_name IN ARRAY ARRAY[
        'users',
        'subjects',
        'topics',
        'reference_notes',
        'attempts',
        'evaluations'
    ]
    LOOP
        BEGIN
            EXECUTE format(
                'SELECT count(*) FROM public.%I',
                table_name
            ) INTO affected;

            RAISE EXCEPTION
                'FAIL: Anonymous read allowed - %',
                table_name;

        EXCEPTION
            WHEN insufficient_privilege THEN NULL;
        END;

        RAISE NOTICE
            'PASS: Anonymous read blocked - %',
            table_name;

        test_count := test_count + 1;
    END LOOP;

    RESET ROLE;

    RAISE NOTICE '====================================';
    RAISE NOTICE 'ALL % RLS CHECKS PASSED', test_count;
    RAISE NOTICE '====================================';

END;
$test$;


-- EXQ-23 exhaustive operation matrix. Reuses the existing transaction/runner.
-- SQL identity simulation: no service-role bypass during tested operations.
-- PostgreSQL administrator is used only for fixture setup and state inspection.
DO $matrix$
DECLARE
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  owner_id uuid; actor_id uuid; other_id uuid;
  subject_id uuid; topic_id uuid; spare_topic uuid;
  attempt_id uuid; spare_attempt uuid; evaluation_id uuid; note_id uuid;
  target_id uuid; inserted_id uuid;
  fixtures jsonb := '{}'; f jsonb;
  tbl text; scan_table text; operation text; access_kind text; actor_label text;
  statement text; assignment text; owner_key text;
  expected_allow boolean; blocked boolean; affected integer;
  before_state jsonb; after_state jsonb; rows_state jsonb;
  matrix_count integer := 0; enabled_count integer := 0;
BEGIN
  INSERT INTO auth.users(id) VALUES (a),(b);
  FOREACH owner_id IN ARRAY ARRAY[a,b] LOOP
    INSERT INTO public.subjects(user_id,name) VALUES(owner_id,'EXQ23 original subject') RETURNING id INTO subject_id;
    INSERT INTO public.topics(user_id,subject_id,title) VALUES(owner_id,subject_id,'EXQ23 original topic') RETURNING id INTO topic_id;
    INSERT INTO public.topics(user_id,subject_id,title) VALUES(owner_id,subject_id,'EXQ23 spare topic') RETURNING id INTO spare_topic;
    INSERT INTO public.reference_notes(user_id,topic_id,content) VALUES(owner_id,topic_id,'EXQ23 original notes') RETURNING id INTO note_id;
    INSERT INTO public.attempts(user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,request_key,request_payload)
    VALUES(owner_id,topic_id,'EXQ23 explanation','beginner','EXQ23 original topic',gen_random_uuid(),'{}') RETURNING id INTO attempt_id;
    INSERT INTO public.attempts(user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,request_key,request_payload)
    VALUES(owner_id,spare_topic,'EXQ23 spare explanation','beginner','EXQ23 spare topic',gen_random_uuid(),'{}') RETURNING id INTO spare_attempt;
    INSERT INTO public.evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version)
    VALUES(owner_id,attempt_id,'[]','[]','EXQ23 original feedback','Why?',80,false,'test','[]','test','test') RETURNING id INTO evaluation_id;
    fixtures := fixtures || jsonb_build_object(owner_id::text,jsonb_build_object(
      'subjects',subject_id,'topics',topic_id,'reference_notes',note_id,
      'attempts',attempt_id,'evaluations',evaluation_id,'spare_topic',spare_topic,'spare_attempt',spare_attempt));
  END LOOP;

  FOREACH tbl IN ARRAY ARRAY['subjects','topics','reference_notes','attempts','evaluations'] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=format('public.%I',tbl)::regclass) THEN
      RAISE EXCEPTION 'RLS is not enabled on %',tbl;
    END IF;
    enabled_count := enabled_count + 1;
    RAISE NOTICE 'PASS EXQ23 | % | RLS enabled',tbl;
  END LOOP;

  FOREACH owner_id IN ARRAY ARRAY[a,b] LOOP
    f := fixtures->owner_id::text;
    other_id := CASE WHEN owner_id=a THEN b ELSE a END;
    subject_id := (f->>'subjects')::uuid;
    spare_topic := (f->>'spare_topic')::uuid;
    spare_attempt := (f->>'spare_attempt')::uuid;
    FOREACH access_kind IN ARRAY ARRAY['owner','other','anonymous'] LOOP
      actor_id := CASE WHEN access_kind='owner' THEN owner_id WHEN access_kind='other' THEN other_id ELSE NULL END;
      actor_label := CASE WHEN actor_id=a THEN 'A' WHEN actor_id=b THEN 'B' ELSE 'anonymous' END;
      FOREACH tbl IN ARRAY ARRAY['subjects','topics','reference_notes','attempts','evaluations'] LOOP
        target_id := (f->>tbl)::uuid;
        FOREACH operation IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE'] LOOP
          -- EXQ-113 routes subject and topic deletion through the server.
          -- Owners can still delete their own reference notes directly.
          expected_allow := access_kind='owner' AND (
            operation='SELECT'
            OR (operation IN ('INSERT','UPDATE') AND tbl IN ('subjects','topics','reference_notes'))
            OR (operation='DELETE' AND tbl='reference_notes')
          );
          inserted_id := gen_random_uuid();
          assignment := CASE tbl WHEN 'subjects' THEN 'name=''EXQ23 changed subject'''
            WHEN 'topics' THEN 'title=''EXQ23 changed topic'''
            WHEN 'reference_notes' THEN 'content=''EXQ23 changed notes'''
            WHEN 'attempts' THEN 'explanation_text=''EXQ23 forged explanation'''
            WHEN 'evaluations' THEN 'match_score=99' END;
          statement := CASE operation
            WHEN 'SELECT' THEN format('SELECT count(*) FROM public.%I WHERE id=$5',tbl)
            WHEN 'UPDATE' THEN format('UPDATE public.%I SET %s WHERE id=$5',tbl,assignment)
            WHEN 'DELETE' THEN format('DELETE FROM public.%I WHERE id=$5',tbl)
            WHEN 'INSERT' THEN CASE tbl
              WHEN 'subjects' THEN 'INSERT INTO public.subjects(id,user_id,name) VALUES($6,$1,''EXQ23 inserted'')'
              WHEN 'topics' THEN 'INSERT INTO public.topics(id,user_id,subject_id,title) VALUES($6,$1,$2,''EXQ23 inserted'')'
              WHEN 'reference_notes' THEN 'INSERT INTO public.reference_notes(id,user_id,topic_id,content) VALUES($6,$1,$3,''EXQ23 inserted'')'
              WHEN 'attempts' THEN 'INSERT INTO public.attempts(id,user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,request_key,request_payload) VALUES($6,$1,$3,''EXQ23 inserted'',''beginner'',''EXQ23'',gen_random_uuid(),''{}'')'
              WHEN 'evaluations' THEN 'INSERT INTO public.evaluations(id,user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version) VALUES($6,$1,$4,''[]'',''[]'',''EXQ23 inserted'',''Why?'',80,false,''test'',''[]'',''test'',''test'')'
            END END;

          -- Compare all fixture records, not just the target row, after denied operations.
          before_state := '{}';
          FOREACH scan_table IN ARRAY ARRAY['users','subjects','topics','reference_notes','attempts','evaluations'] LOOP
            owner_key := CASE WHEN scan_table='users' THEN 'id' ELSE 'user_id' END;
            EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id),''[]''::jsonb) FROM public.%I r WHERE %I IN ($1,$2)',scan_table,owner_key)
            INTO rows_state USING a,b;
            before_state := before_state || jsonb_build_object(scan_table,rows_state);
          END LOOP;

          -- Every operation has its own rollback scope so owner deletes do not
          -- invalidate later fixtures. Assertion failures are NOT swallowed.
          BEGIN
            PERFORM set_config('request.jwt.claim.sub',coalesce(actor_id::text,''),true);
            PERFORM set_config('request.jwt.claims',CASE WHEN actor_id IS NULL THEN '{}' ELSE jsonb_build_object('sub',actor_id)::text END,true);
            IF actor_id IS NULL THEN SET LOCAL ROLE anon; ELSE SET LOCAL ROLE authenticated; END IF;
            IF current_user <> (CASE WHEN actor_id IS NULL THEN 'anon' ELSE 'authenticated' END)
              OR auth.uid() IS DISTINCT FROM actor_id
              OR (SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user) THEN
              RAISE EXCEPTION 'Invalid test role/identity or RLS bypass';
            END IF;
            blocked := false; affected := 0;
            BEGIN
              IF operation='SELECT' THEN
                EXECUTE statement INTO affected USING owner_id,subject_id,spare_topic,spare_attempt,target_id,inserted_id;
              ELSE
                EXECUTE statement USING owner_id,subject_id,spare_topic,spare_attempt,target_id,inserted_id;
                GET DIAGNOSTICS affected=ROW_COUNT;
              END IF;
            EXCEPTION WHEN insufficient_privilege THEN blocked:=true;
            END;
            IF expected_allow AND (blocked OR affected<>1) THEN
              RAISE EXCEPTION 'Expected allowed operation: % % %',access_kind,tbl,operation;
            END IF;
            IF NOT expected_allow AND NOT blocked AND (affected<>0 OR operation='INSERT') THEN
              RAISE EXCEPTION 'Unauthorized operation succeeded: % % %',access_kind,tbl,operation;
            END IF;
            RESET ROLE;
            after_state := '{}';
            FOREACH scan_table IN ARRAY ARRAY['users','subjects','topics','reference_notes','attempts','evaluations'] LOOP
              owner_key := CASE WHEN scan_table='users' THEN 'id' ELSE 'user_id' END;
              EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id),''[]''::jsonb) FROM public.%I r WHERE %I IN ($1,$2)',scan_table,owner_key)
              INTO rows_state USING a,b;
              after_state := after_state || jsonb_build_object(scan_table,rows_state);
            END LOOP;
            IF NOT expected_allow AND after_state IS DISTINCT FROM before_state THEN
              RAISE EXCEPTION 'Denied operation changed fixture data: % % %',access_kind,tbl,operation;
            END IF;
            IF expected_allow AND operation<>'SELECT' AND after_state IS NOT DISTINCT FROM before_state THEN
              RAISE EXCEPTION 'Allowed write did not change data: % %',tbl,operation;
            END IF;
            SET CONSTRAINTS ALL IMMEDIATE;
            RAISE EXCEPTION USING ERRCODE='ZX023', MESSAGE='Rollback successful individual matrix case';
          EXCEPTION WHEN SQLSTATE 'ZX023' THEN NULL;
          END;
          matrix_count:=matrix_count+1;
          RAISE NOTICE 'PASS EXQ23 | actor=% | owner=% | % | % | % | expected=%',actor_label,
            CASE WHEN owner_id=a THEN 'A' ELSE 'B' END,access_kind,tbl,operation,
            CASE WHEN expected_allow THEN 'ALLOW' ELSE 'DENY; fixture state unchanged' END;
        END LOOP;
      END LOOP;
    END LOOP;
  END LOOP;
  IF matrix_count<>120 OR enabled_count<>5 THEN RAISE EXCEPTION 'Incomplete matrix'; END IF;
  RAISE NOTICE 'ALL 120 EXQ23 MATRIX CASES AND 5 RLS-ENABLED CHECKS PASSED';
END;
$matrix$;

ROLLBACK;
