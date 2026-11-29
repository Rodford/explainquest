-- EXQ-29: Gamification Foundation Schema
-- Requires the core users and topics tables.

BEGIN;

-- Quest definitions
CREATE TABLE public.quests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    topic_id UUID NOT NULL
        REFERENCES public.topics(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    xp_reward INTEGER NOT NULL DEFAULT 50
        CHECK (xp_reward > 0),
    required_match_score INTEGER NOT NULL DEFAULT 70
        CHECK (required_match_score BETWEEN 0 AND 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Quests assigned to individual users
CREATE TABLE public.user_quests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL
        REFERENCES public.users(id) ON DELETE CASCADE,
    quest_id UUID NOT NULL
        REFERENCES public.quests(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'completed', 'expired')),
    assigned_date DATE NOT NULL DEFAULT CURRENT_DATE,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, quest_id, assigned_date),
    UNIQUE (id, user_id)
);

-- Experience point transaction history
CREATE TABLE public.xp_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL
        REFERENCES public.users(id) ON DELETE CASCADE,
    user_quest_id UUID UNIQUE,
    amount INTEGER NOT NULL DEFAULT 50
        CHECK (amount > 0),
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    FOREIGN KEY (user_quest_id, user_id)
        REFERENCES public.user_quests(id, user_id)
        ON DELETE CASCADE
);

-- User achievement records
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

-- Indexes
CREATE INDEX idx_quests_topic_id
    ON public.quests(topic_id);

CREATE INDEX idx_user_quests_user_id
    ON public.user_quests(user_id);

CREATE INDEX idx_user_quests_quest_id
    ON public.user_quests(quest_id);

CREATE INDEX idx_xp_transactions_user_id
    ON public.xp_transactions(user_id);

CREATE INDEX idx_achievements_user_id
    ON public.achievements(user_id);

-- Enable Row-Level Security
ALTER TABLE public.quests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_quests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;

-- Keep client access disabled until ownership
-- policies and authentication mappings are confirmed.
REVOKE ALL ON TABLE
    public.quests,
    public.user_quests,
    public.xp_transactions,
    public.achievements
FROM anon, authenticated;

COMMIT;