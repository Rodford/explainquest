begin;

create table public.instructor_grants (
  user_id uuid primary key references public.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);

alter table public.instructor_grants enable row level security;
revoke all on public.instructor_grants from public, anon, authenticated, service_role;
grant select on public.instructor_grants to authenticated;
grant select, insert, delete on public.instructor_grants to service_role;

create policy read_own_instructor_grant on public.instructor_grants
  for select to authenticated using (user_id = (select auth.uid()));

commit;
