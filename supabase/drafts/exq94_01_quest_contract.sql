-- LOCAL CANDIDATE: reconcile with EXQ-29 before generating/applying migrations.
-- Minimum SDD 8.6 quest/reward contract needed by EXQ-94. No quest award API.
begin;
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
commit;

