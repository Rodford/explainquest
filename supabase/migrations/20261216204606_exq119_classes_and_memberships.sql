begin;

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  name text not null check (name ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index classes_instructor_idx on public.classes(instructor_id);
create trigger touch_updated_at before update on public.classes
  for each row execute function public.set_updated_at();

create table public.class_memberships (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  primary key (class_id, student_id)
);
create index class_memberships_student_idx on public.class_memberships(student_id);

-- Keep the ownership lookup independent of the class and roster read policies.
create schema if not exists class_private;
revoke all on schema class_private from public, anon, authenticated;
grant usage on schema class_private to authenticated;
create function class_private.manages_class(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classes c
    join public.instructor_grants g on g.user_id = c.instructor_id
    where c.id = target and c.instructor_id = (select auth.uid())
  )
$$;
revoke all on function class_private.manages_class(uuid) from public, anon, authenticated;
grant execute on function class_private.manages_class(uuid) to authenticated;

alter table public.classes enable row level security;
alter table public.class_memberships enable row level security;
revoke all on public.classes, public.class_memberships from public, anon, authenticated, service_role;
grant select, insert (name), update (name) on public.classes to authenticated;
grant select, insert (class_id, student_id), delete on public.class_memberships to authenticated;

create policy read_classes on public.classes for select to authenticated using (
  (instructor_id = (select auth.uid()) and exists (
    select 1 from public.instructor_grants where user_id = (select auth.uid())
  )) or exists (
    select 1 from public.class_memberships m
    where m.class_id = classes.id and m.student_id = (select auth.uid())
  )
);
create policy create_classes on public.classes for insert to authenticated with check (
  instructor_id = (select auth.uid()) and exists (
    select 1 from public.instructor_grants where user_id = (select auth.uid())
  )
);
create policy rename_classes on public.classes for update to authenticated
  using (class_private.manages_class(id)) with check (class_private.manages_class(id));

create policy read_memberships on public.class_memberships for select to authenticated
  using (student_id = (select auth.uid()) or class_private.manages_class(class_id));
create policy enroll_students on public.class_memberships for insert to authenticated
  with check (class_private.manages_class(class_id));
create policy remove_students on public.class_memberships for delete to authenticated
  using (class_private.manages_class(class_id));

commit;
