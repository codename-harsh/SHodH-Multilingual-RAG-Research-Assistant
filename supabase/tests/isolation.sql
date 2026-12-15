-- Run only against an empty disposable Postgres instance, never a hosted project.
-- Minimal role and schema fixtures exercise our migration without external services.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select current_setting('test.uid')::uuid $$;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit integer);
create table storage.objects(bucket_id text, name text);
create function storage.foldername(text) returns text[] language sql immutable as
  $$ select string_to_array($1,'/') $$;
alter table storage.objects enable row level security;
grant usage on schema storage,auth to authenticated;
grant select,insert,update,delete on storage.objects to authenticated;

\i /sql/migrations/20261215_studio.sql

insert into auth.users values
 ('11111111-1111-1111-1111-111111111111'),
 ('22222222-2222-2222-2222-222222222222');
set role authenticated;
set test.uid = '11111111-1111-1111-1111-111111111111';
insert into public.studio_objects(name,payload) values ('anvyrith-history','[1]');
insert into storage.objects values ('research',auth.uid()::text||'/sample');
set test.uid = '22222222-2222-2222-2222-222222222222';
insert into public.studio_objects(name,payload) values ('anvyrith-history','[2]');
do $$
begin
  if (select count(*) from public.studio_objects) <> 1 or
     (select payload from public.studio_objects) <> '[2]'::jsonb or
     exists (select from storage.objects) then raise exception 'incorrect visibility'; end if;
  if has_table_privilege('authenticated','public.studio_connections','SELECT')
    or has_table_privilege('anon','public.studio_objects','SELECT') then
    raise exception 'incorrect grants'; end if;
  begin
    insert into storage.objects values ('research','11111111-1111-1111-1111-111111111111/sample');
    raise exception 'cross-account storage write allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.studio_objects set owner='11111111-1111-1111-1111-111111111111',name='other';
    raise exception 'ownership reassignment allowed';
  exception when insufficient_privilege then null;
  end;
  delete from public.studio_objects;
  delete from storage.objects;
end $$;
set test.uid = '11111111-1111-1111-1111-111111111111';
do $$
begin
 if (select count(*) from public.studio_objects) <> 1 or
    (select count(*) from storage.objects) <> 1 then raise exception 'incorrect delete permissions'; end if;
end $$;
select 'isolation checks passed' as result;
