begin;

create table public.class_materials (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  title text not null check (title ~ '[^[:space:]]'),
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index class_materials_class_idx on public.class_materials(class_id);
create trigger touch_updated_at before update on public.class_materials
  for each row execute function public.set_updated_at();

alter table public.class_materials enable row level security;
revoke all on public.class_materials from public, anon, authenticated, service_role;
grant select, insert (class_id, title, content), update (title, content)
  on public.class_materials to authenticated;

-- Class visibility already accounts for active ownership and current enrollment.
create policy read_class_materials on public.class_materials for select to authenticated
  using (exists (select 1 from public.classes c where c.id = class_materials.class_id));
create policy create_class_materials on public.class_materials for insert to authenticated
  with check (class_private.manages_class(class_id));
create policy edit_class_materials on public.class_materials for update to authenticated
  using (class_private.manages_class(class_id)) with check (class_private.manages_class(class_id));

commit;
