-- Read-only checks. Run after the migration in the Supabase SQL Editor.
-- 1. Expect six rows; each row should have row_security_enabled = true.
select tablename, rowsecurity as row_security_enabled
from pg_tables where schemaname = 'public'
and tablename in ('users','subjects','topics','reference_notes','attempts','evaluations')
order by tablename;

-- 2. Expect one UUID id and two timestamptz columns per table (18 rows).
-- All timestamp defaults must be now(). users.id intentionally comes from Auth;
-- the other five IDs default to gen_random_uuid().
select table_name,column_name,data_type,column_default,is_nullable
from information_schema.columns where table_schema='public'
and table_name in ('users','subjects','topics','reference_notes','attempts','evaluations')
and column_name in ('id','created_at','updated_at') order by table_name,column_name;

-- 3. Review primary keys, ownership foreign keys, unique constraints and cascades.
select c.conrelid::regclass as table_name,c.conname,pg_get_constraintdef(c.oid) as definition
from pg_constraint c join pg_namespace n on n.oid=c.connamespace
where n.nspname='public' and c.conrelid in
('public.users'::regclass,'public.subjects'::regclass,'public.topics'::regclass,
 'public.reference_notes'::regclass,'public.attempts'::regclass,'public.evaluations'::regclass)
and c.contype in ('p','f','u') order by table_name::text,c.conname;

-- 4. Expect authenticated read policies on all six tables and write policies
-- only on profiles (update), subjects, topics and notes. No browser AI writes.
select tablename,policyname,roles,cmd,qual,with_check from pg_policies
where schemaname='public' and tablename in
('users','subjects','topics','reference_notes','attempts','evaluations')
order by tablename,policyname;

-- 5. Signup profile trigger must exist and be enabled (O).
select tgname,tgenabled from pg_trigger
where tgrelid='auth.users'::regclass and tgname='explainquest_user_created';

-- 6. Inspect indexes supporting ownership, history and parent deletion.
select tablename,indexname,indexdef from pg_indexes where schemaname='public'
and tablename in ('users','subjects','topics','reference_notes','attempts','evaluations')
order by tablename,indexname;
