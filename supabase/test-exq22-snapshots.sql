-- Run the entire file in LOCAL Supabase Studio as postgres.
-- All fixture changes are rolled back.
begin;

do $test$
declare
  student uuid := gen_random_uuid();
  subject uuid;
  topic uuid;
  original uuid;
  revision uuid;
  retry_token uuid := gen_random_uuid();
  rejected boolean;
begin
  insert into auth.users(id) values (student);

  insert into public.subjects(user_id, name)
  values (student, 'Snapshot test')
  returning id into subject;

  insert into public.topics(user_id, subject_id, title)
  values (student, subject, 'Loops')
  returning id into topic;

  insert into public.attempts(
    user_id, topic_id, explanation_text, difficulty,
    topic_title_snapshot, reference_notes_snapshot,
    request_key, request_payload
  )
  values (
    student, topic, 'A loop repeats.', 'beginner',
    'Loops', 'Original notes.',
    gen_random_uuid(), '{}'
  )
  returning id into original;

  -- Changing the saved notes must fail.
  rejected := false;
  begin
    update public.attempts
    set reference_notes_snapshot = 'Overwritten notes.'
    where id = original;
  exception when check_violation then
    rejected := true;
  end;

  if not rejected then
    raise exception 'FAIL: saved notes could be overwritten';
  end if;

  -- Changing the saved title must also fail.
  rejected := false;
  begin
    update public.attempts
    set topic_title_snapshot = 'Overwritten title'
    where id = original;
  exception when check_violation then
    rejected := true;
  end;

  if not rejected then
    raise exception 'FAIL: saved title could be overwritten';
  end if;

  -- Processing fields must remain editable.
  update public.attempts
  set status = 'processing', evaluation_token = retry_token
  where id = original;

  if not exists (
    select 1 from public.attempts
    where id = original
      and status = 'processing'
      and evaluation_token = retry_token
      and topic_title_snapshot = 'Loops'
      and reference_notes_snapshot = 'Original notes.'
  ) then
    raise exception 'FAIL: processing update failed or snapshots changed';
  end if;

  -- Assigning the same snapshot values must remain allowed.
  update public.attempts
  set topic_title_snapshot = 'Loops',
      reference_notes_snapshot = 'Original notes.'
  where id = original;

  -- A revision is a new record and may have its own snapshot.
  insert into public.attempts(
    user_id, topic_id, explanation_text, difficulty,
    prior_attempt_id, topic_title_snapshot,
    reference_notes_snapshot, request_key, request_payload
  )
  values (
    student, topic, 'A loop repeats until its condition is false.',
    'beginner', original, 'Loops', 'Revised notes.',
    gen_random_uuid(), '{}'
  )
  returning id into revision;

  set constraints all immediate;

  if not exists (
    select 1 from public.attempts
    where id = revision
      and prior_attempt_id = original
      and reference_notes_snapshot = 'Revised notes.'
  ) then
    raise exception 'FAIL: linked revision was not saved correctly';
  end if;

  raise notice
    'PASS: snapshot changes rejected; originals preserved; processing updates, unchanged values, and linked revision accepted.';
end;
$test$;

rollback;