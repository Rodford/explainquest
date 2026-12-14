begin;

-- From exq94_01_quest_contract.sql
create table public.quests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.users(id) on delete cascade,
 topic_id uuid,
 quest_date date not null,
 status text not null default 'open' check(status in ('open','completed','cancelled')),
 qualifying_attempt_id uuid,
 completed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(id,user_id),
 check ((status='completed') = (completed_at is not null)),
 check (status='completed' or qualifying_attempt_id is null),
 check (status<>'open' or topic_id is not null),
 foreign key(topic_id,user_id) references public.topics(id,user_id) on delete set null (topic_id),
 foreign key(qualifying_attempt_id,user_id) references public.attempts(id,user_id) on delete set null (qualifying_attempt_id),
 foreign key(qualifying_attempt_id,topic_id,user_id) references public.attempts(id,topic_id,user_id) deferrable initially deferred
);
create table public.xp_events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.users(id) on delete cascade,
 quest_id uuid not null unique,
 xp_amount integer not null check(xp_amount>0),
 earned_at timestamptz not null default now(),
 foreign key(quest_id,user_id) references public.quests(id,user_id) on delete cascade
);
create table public.user_progress (
 user_id uuid primary key references public.users(id) on delete cascade,
 xp_total bigint not null default 0 check(xp_total>=0),
 streak_count integer not null default 0 check(streak_count>=0),
 last_qualified_date date
);
create index quests_owner_date_idx on public.quests(user_id,quest_date desc);
create index quests_topic_owner_idx on public.quests(topic_id,user_id);
create index quests_attempt_owner_idx on public.quests(qualifying_attempt_id,user_id);
create index quests_attempt_topic_owner_idx on public.quests(qualifying_attempt_id,topic_id,user_id);
create index xp_events_owner_idx on public.xp_events(user_id);
do $$
declare t text;
begin
 foreach t in array array['quests','xp_events','user_progress'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('grant all on public.%I to service_role',t);
  execute format('create policy read_own on public.%I for select to authenticated using ((select auth.uid())=user_id)',t);
 end loop;
end;
$$;
create trigger touch_updated_at before update on public.quests for each row execute function public.set_updated_at();

-- From exq29_gamification_extension.sql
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

-- From exq94_02_topic_deletion.sql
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
