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

ROLLBACK;