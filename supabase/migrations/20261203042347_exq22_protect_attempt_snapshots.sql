begin;

create function public.protect_attempt_snapshots()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.topic_title_snapshot is distinct from old.topic_title_snapshot
     or new.reference_notes_snapshot is distinct from old.reference_notes_snapshot
  then
    raise exception
      'Saved attempt snapshots cannot be changed. Create a revision instead.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_attempt_snapshots()
from public, anon, authenticated;

create trigger protect_attempt_snapshots
before update on public.attempts
for each row
execute function public.protect_attempt_snapshots();

commit;