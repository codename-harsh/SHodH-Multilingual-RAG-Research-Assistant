begin;
create table public.studio_objects(
 owner uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null check(length(name) between 1 and 160),
 payload jsonb not null check(octet_length(payload::text)<=3000000),
 primary key(owner,name)
);
alter table public.studio_objects enable row level security;
revoke all on public.studio_objects from anon, public;
grant select,insert,update,delete on public.studio_objects to authenticated;
create policy own_objects on public.studio_objects for all to authenticated
using ((select auth.uid())=owner) with check ((select auth.uid())=owner);
create table public.studio_connections(
 owner uuid primary key references auth.users on delete cascade,
 sealed text not null);
alter table public.studio_connections enable row level security;
revoke all on public.studio_connections from anon,authenticated,public;
grant all on public.studio_connections to service_role;
insert into storage.buckets(id,name,public,file_size_limit)
values ('research','research',false,26000000);
create policy own_research on storage.objects for all to authenticated
using(bucket_id='research' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check(bucket_id='research' and (storage.foldername(name))[1]=(select auth.uid())::text);
commit;
