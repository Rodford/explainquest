-- EXQ-29: Gamification Foundation Tests

DO $$
DECLARE
    test_user UUID;
    second_user UUID;
    test_topic UUID;
    test_quest UUID;
    test_user_quest UUID;
    reward INTEGER;
    required_score INTEGER;
    quest_status TEXT;
    awarded_xp INTEGER;
BEGIN
    -- Create test data
    INSERT INTO public.users DEFAULT VALUES
    RETURNING id INTO test_user;

    INSERT INTO public.users DEFAULT VALUES
    RETURNING id INTO second_user;

    INSERT INTO public.topics DEFAULT VALUES
    RETURNING id INTO test_topic;

    INSERT INTO public.quests (topic_id, title)
    VALUES (test_topic, 'Test Quest')
    RETURNING id, xp_reward, required_match_score
    INTO test_quest, reward, required_score;

    -- Test 1: Default XP reward
    IF reward IS DISTINCT FROM 50 THEN
        RAISE EXCEPTION 'FAIL: Default XP reward';
    END IF;

    RAISE NOTICE 'PASS: Default XP reward is 50';

    -- Test 2: Default required score
    IF required_score IS DISTINCT FROM 70 THEN
        RAISE EXCEPTION 'FAIL: Required match score';
    END IF;

    RAISE NOTICE 'PASS: Required match score is 70';

    -- Test 3: Default quest status
    INSERT INTO public.user_quests (user_id, quest_id)
    VALUES (test_user, test_quest)
    RETURNING id, status
    INTO test_user_quest, quest_status;

    IF quest_status IS DISTINCT FROM 'pending' THEN
        RAISE EXCEPTION 'FAIL: Default quest status';
    END IF;

    RAISE NOTICE 'PASS: Default quest status is pending';

    -- Test 4: Prevent duplicate daily quests
    BEGIN
        INSERT INTO public.user_quests (user_id, quest_id)
        VALUES (test_user, test_quest);

        RAISE EXCEPTION 'FAIL: Duplicate quest allowed';
    EXCEPTION
        WHEN unique_violation THEN
            RAISE NOTICE 'PASS: Duplicate quest prevented';
    END;

    -- Test 5: Award XP
    INSERT INTO public.xp_transactions (
        user_id, user_quest_id, reason
    )
    VALUES (
        test_user, test_user_quest, 'Quest completed'
    )
    RETURNING amount INTO awarded_xp;

    IF awarded_xp IS DISTINCT FROM 50 THEN
        RAISE EXCEPTION 'FAIL: Incorrect XP amount';
    END IF;

    RAISE NOTICE 'PASS: Default XP transaction is 50';

    -- Test 6: Prevent duplicate XP awards
    BEGIN
        INSERT INTO public.xp_transactions (
            user_id, user_quest_id, reason
        )
        VALUES (
            test_user, test_user_quest, 'Duplicate reward'
        );

        RAISE EXCEPTION 'FAIL: Duplicate XP allowed';
    EXCEPTION
        WHEN unique_violation THEN
            RAISE NOTICE 'PASS: Duplicate XP prevented';
    END;

    -- Test 7: Prevent negative XP
    BEGIN
        INSERT INTO public.xp_transactions (
            user_id, amount, reason
        )
        VALUES (test_user, -50, 'Invalid reward');

        RAISE EXCEPTION 'FAIL: Negative XP allowed';
    EXCEPTION
        WHEN check_violation THEN
            RAISE NOTICE 'PASS: Negative XP prevented';
    END;

    -- Test 8: Prevent invalid match scores
    BEGIN
        INSERT INTO public.quests (
            topic_id, title, required_match_score
        )
        VALUES (test_topic, 'Invalid Quest', 101);

        RAISE EXCEPTION 'FAIL: Invalid score allowed';
    EXCEPTION
        WHEN check_violation THEN
            RAISE NOTICE 'PASS: Invalid score prevented';
    END;

    -- Test 9: Prevent invalid foreign keys
    BEGIN
        INSERT INTO public.quests (topic_id, title)
        VALUES (gen_random_uuid(), 'Invalid Topic');

        RAISE EXCEPTION 'FAIL: Invalid foreign key';
    EXCEPTION
        WHEN foreign_key_violation THEN
            RAISE NOTICE 'PASS: Foreign key enforced';
    END;

    -- Test 10: Prevent duplicate achievements
    INSERT INTO public.achievements (
        user_id, achievement_code, title
    )
    VALUES (test_user, 'first_quest', 'First Quest');

    BEGIN
        INSERT INTO public.achievements (
            user_id, achievement_code, title
        )
        VALUES (test_user, 'first_quest', 'First Quest');

        RAISE EXCEPTION 'FAIL: Duplicate achievement';
    EXCEPTION
        WHEN unique_violation THEN
            RAISE NOTICE 'PASS: Duplicate achievement prevented';
    END;

    -- Test 11: Prevent cross-user XP associations
    -- Use a second quest assignment without an XP record
    -- so a duplicate constraint cannot mask the result.
    INSERT INTO public.user_quests (user_id, quest_id)
    VALUES (second_user, test_quest)
    RETURNING id INTO test_user_quest;

    BEGIN
        INSERT INTO public.xp_transactions (
            user_id, user_quest_id, reason
        )
        VALUES (
            test_user, test_user_quest, 'Wrong owner'
        );

        RAISE EXCEPTION 'FAIL: Cross-user XP allowed';
    EXCEPTION
        WHEN foreign_key_violation THEN
            RAISE NOTICE 'PASS: Cross-user XP association prevented';
    END;

    RAISE NOTICE 'ALL 11 GAMIFICATION TESTS PASSED';

END;
$$;