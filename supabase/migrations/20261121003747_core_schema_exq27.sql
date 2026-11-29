-- EXQ-27. Apply once through Supabase migrations; do not replay manually.
-- Jira names: users = SDD profiles; evaluations = SDD feedback.
-- Credentials remain exclusively in Supabase auth.users.
begin;

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 200),
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (subject_id, user_id) references public.subjects(id, user_id) on delete cascade
);

create table public.reference_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  topic_id uuid not null unique,
  content text not null default '' check (char_length(content) <= 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (topic_id, user_id) references public.topics(id, user_id) on delete cascade
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  topic_id uuid not null,
  explanation_text text not null check (char_length(btrim(explanation_text)) between 1 and 10000),
  difficulty text not null check (difficulty in ('beginner', 'intermediate')),
  prior_attempt_id uuid,
  topic_title_snapshot text not null,
  reference_notes_snapshot text not null default '',
  status text not null default 'pending' check (status in ('pending','processing','completed','failed')),
  request_key uuid not null,
  request_payload jsonb not null check (jsonb_typeof(request_payload) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, request_key),
  unique (id, user_id),
  unique (id, topic_id, user_id),
  check (prior_attempt_id is distinct from id),
  foreign key (topic_id, user_id) references public.topics(id, user_id) on delete cascade,
  -- NO ACTION deferrable permits whole-topic/account cascades, but prevents
  -- removing only the original while leaving dangling revision history.
  foreign key (prior_attempt_id, topic_id, user_id)
    references public.attempts(id, topic_id, user_id) on delete no action deferrable initially deferred
);

create table public.evaluations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  attempt_id uuid not null unique,
  strengths jsonb not null check (jsonb_typeof(strengths) = 'array'),
  gaps jsonb not null check (jsonb_typeof(gaps) = 'array'),
  feedback_text text not null,
  follow_up_question text not null,
  match_score integer not null check (match_score between 0 and 100),
  needs_more_context boolean not null,
  rubric_version text not null check (length(btrim(rubric_version)) > 0),
  criterion_results jsonb not null check (jsonb_typeof(criterion_results) = 'array'),
  model_identifier text not null check (length(btrim(model_identifier)) > 0),
  prompt_version text not null check (length(btrim(prompt_version)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (attempt_id, user_id) references public.attempts(id, user_id) on delete cascade
);

create index subjects_user_id_idx on public.subjects(user_id);
create index topics_user_subject_idx on public.topics(user_id, subject_id);
create index topics_subject_owner_idx on public.topics(subject_id, user_id);
create index reference_notes_user_id_idx on public.reference_notes(user_id);
create index attempts_user_topic_date_idx on public.attempts(user_id, topic_id, created_at desc, id desc);
create index attempts_topic_owner_idx on public.attempts(topic_id, user_id);
create index attempts_prior_idx on public.attempts(prior_attempt_id, topic_id, user_id);
create index evaluations_user_id_idx on public.evaluations(user_id);

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
revoke all on function public.set_updated_at() from public;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users(id) values (new.id);
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public;
create trigger explainquest_user_created after insert on auth.users
for each row execute function public.handle_new_user();
insert into public.users(id) select id from auth.users on conflict (id) do nothing;

do $$
declare t text;
begin
  foreach t in array array['users','subjects','topics','reference_notes','attempts','evaluations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
    execute format('create policy read_own on public.%I for select to authenticated using ((select auth.uid()) = %I)', t, case when t = 'users' then 'id' else 'user_id' end);
  end loop;
  foreach t in array array['subjects','topics','reference_notes'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy insert_own on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy update_own on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy delete_own on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;
grant update(display_name, timezone) on public.users to authenticated;
create policy update_own on public.users for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

comment on table public.users is 'SDD profiles: app profile only; auth.users owns credentials and identity.';
comment on table public.reference_notes is 'SDD topic reference notes normalized to one optional row per topic (Jira EXQ-27).';
comment on table public.evaluations is 'SDD feedback: one successful evaluation per saved attempt. Server writes only.';
comment on column public.attempts.request_payload is 'Normalized original submission for EXQ-81 key-reuse comparison; server supplied.';
commit;
