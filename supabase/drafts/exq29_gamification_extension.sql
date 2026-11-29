-- EXQ-29: Gamification foundation extension
-- Requires Rodney's EXQ-94 quest contract.
-- Pending team review before migration.

BEGIN;

ALTER TABLE public.quests
    ADD COLUMN xp_reward INTEGER NOT NULL DEFAULT 50
        CHECK (xp_reward > 0),
    ADD COLUMN required_match_score INTEGER NOT NULL DEFAULT 70
        CHECK (required_match_score BETWEEN 0 AND 100);

ALTER TABLE public.xp_events
    ALTER COLUMN xp_amount SET DEFAULT 50;

CREATE TABLE public.achievements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL
        REFERENCES public.users(id) ON DELETE CASCADE,
    achievement_code TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (user_id, achievement_code)
);

CREATE INDEX achievements_user_id_idx
    ON public.achievements(user_id);

ALTER TABLE public.achievements
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.achievements
    FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.achievements
    TO authenticated;

GRANT ALL ON public.achievements
    TO service_role;

CREATE POLICY read_own
    ON public.achievements
    FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

COMMIT;