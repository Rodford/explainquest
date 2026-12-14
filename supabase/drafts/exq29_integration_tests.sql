-- EXQ-29: Gamification integration tests
-- Run inside a rollback transaction.

DO $test$
DECLARE
    student_a UUID := gen_random_uuid();
    student_b UUID := gen_random_uuid();
    subject_a UUID;
    topic_a UUID;
    completed_quest UUID;
    open_quest UUID;
    reward INTEGER;
    required_score INTEGER;
    awarded_xp INTEGER;
    affected INTEGER;

BEGIN

    INSERT INTO auth.users(id)
    VALUES (student_a), (student_b);

    INSERT INTO public.subjects(user_id, name)
    VALUES (student_a, 'Gamification Test')
    RETURNING id INTO subject_a;

    INSERT INTO public.topics(user_id, subject_id, title)
    VALUES (student_a, subject_a, 'Programming')
    RETURNING id INTO topic_a;

    -- Test 1: Quest defaults
    INSERT INTO public.quests(
        user_id, topic_id, quest_date,
        status, completed_at
    )
    VALUES (
        student_a, topic_a, CURRENT_DATE - 1,
        'completed', now()
    )
    RETURNING id, xp_reward, required_match_score
    INTO completed_quest, reward, required_score;

    IF reward IS DISTINCT FROM 50
       OR required_score IS DISTINCT FROM 70 THEN
        RAISE EXCEPTION 'FAIL: Quest defaults';
    END IF;

    RAISE NOTICE 'PASS: Quest defaults are 50 XP and 70 percent';

    -- Test 2: Default XP transaction
    INSERT INTO public.xp_events(user_id, quest_id)
    VALUES (student_a, completed_quest)
    RETURNING xp_amount INTO awarded_xp;

    IF awarded_xp IS DISTINCT FROM 50 THEN
        RAISE EXCEPTION 'FAIL: Default XP';
    END IF;

    RAISE NOTICE 'PASS: Default XP event is 50';

    INSERT INTO public.user_progress(user_id, xp_total)
    VALUES (student_a, 50);

    -- Test 3: Duplicate XP prevention
    BEGIN
        INSERT INTO public.xp_events(user_id, quest_id)
        VALUES (student_a, completed_quest);

        RAISE EXCEPTION 'FAIL: Duplicate XP allowed';

    EXCEPTION
        WHEN unique_violation THEN
            RAISE NOTICE 'PASS: Duplicate XP blocked';
    END;

    -- Create an open quest.
    INSERT INTO public.quests(
        user_id, topic_id, quest_date
    )
    VALUES (
        student_a, topic_a, CURRENT_DATE
    )
    RETURNING id INTO open_quest;

    -- Test 4: Cross-user reward prevention
    BEGIN
        INSERT INTO public.xp_events(user_id, quest_id)
        VALUES (student_b, open_quest);

        RAISE EXCEPTION 'FAIL: Cross-user XP allowed';

    EXCEPTION
        WHEN foreign_key_violation THEN
            RAISE NOTICE 'PASS: Cross-user XP blocked';
    END;

    -- Test 5: Achievement uniqueness
    INSERT INTO public.achievements(
        user_id, achievement_code, title
    )
    VALUES (
        student_a, 'first_quest', 'First Quest'
    );

    BEGIN
        INSERT INTO public.achievements(
            user_id, achievement_code, title
        )
        VALUES (
            student_a, 'first_quest', 'First Quest'
        );

        RAISE EXCEPTION 'FAIL: Duplicate achievement';

    EXCEPTION
        WHEN unique_violation THEN
            RAISE NOTICE 'PASS: Duplicate achievement blocked';
    END;

    -- Test 6: Achievement isolation
    PERFORM set_config(
        'request.jwt.claim.sub',
        student_a::text,
        true
    );

    SET LOCAL ROLE authenticated;

    SELECT count(*) INTO affected
    FROM public.achievements
    WHERE user_id = student_a;

    IF affected <> 1 THEN
        RAISE EXCEPTION 'FAIL: Own achievement hidden';
    END IF;

    RESET ROLE;

    PERFORM set_config(
        'request.jwt.claim.sub',
        student_b::text,
        true
    );

    SET LOCAL ROLE authenticated;

    SELECT count(*) INTO affected
    FROM public.achievements
    WHERE user_id = student_a;

    IF affected <> 0 THEN
        RAISE EXCEPTION 'FAIL: Cross-user achievement read';
    END IF;

    RAISE NOTICE 'PASS: Achievement ownership enforced';

    RESET ROLE;

    -- Test 7: Prevent students granting themselves rewards.
    PERFORM set_config(
        'request.jwt.claim.sub',
        student_a::text,
        true
    );

    SET LOCAL ROLE authenticated;

    BEGIN
        UPDATE public.xp_events
        SET xp_amount = 99999
        WHERE quest_id = completed_quest;

        RAISE EXCEPTION 'FAIL: Client modified XP';

    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    BEGIN
        INSERT INTO public.achievements(
            user_id, achievement_code, title
        )
        VALUES (
            student_a, 'forged', 'Forged Achievement'
        );

        RAISE EXCEPTION 'FAIL: Client created achievement';

    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    RESET ROLE;

    RAISE NOTICE 'PASS: Unauthorized reward writes blocked';

    -- Test 8: Compatibility with EXQ-94 topic deletion
    DELETE FROM public.topics
    WHERE id = topic_a;

    SET CONSTRAINTS ALL IMMEDIATE;

    IF NOT EXISTS (
        SELECT 1 FROM public.quests
        WHERE id = completed_quest
          AND topic_id IS NULL
          AND status = 'completed'
          AND completed_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'FAIL: Completed quest not preserved';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.quests
        WHERE id = open_quest
          AND topic_id IS NULL
          AND status = 'cancelled'
    ) THEN
        RAISE EXCEPTION 'FAIL: Open quest not cancelled';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.xp_events
        WHERE quest_id = completed_quest
          AND xp_amount = 50
    ) THEN
        RAISE EXCEPTION 'FAIL: Earned XP lost';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.user_progress
        WHERE user_id = student_a
          AND xp_total = 50
    ) THEN
        RAISE EXCEPTION 'FAIL: Student progress lost';
    END IF;

    RAISE NOTICE 'PASS: Topic deletion preserves earned progress';

    RAISE NOTICE 'ALL 8 GAMIFICATION INTEGRATION CHECKS PASSED';

END;
$test$;