begin;
set local lock_timeout = '5s';

-- The application writes only normalized WebP variants with a server credential.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('event-covers','event-covers',false,4194304,array['image/webp']);
create policy event_covers_no_direct_access on storage.objects as restrictive
 for all to anon,authenticated using (bucket_id <> 'event-covers')
 with check (bucket_id <> 'event-covers');

create table communityhub_private.event_covers (
 subject_id uuid primary key,
 event_id uuid not null references public.events(id),
 version uuid unique,
 uploader_id uuid not null references public.profiles(id),
 source_note text,
 status text not null check (status in ('pending','public','signed_in','rejected','removed')),
 updated_at timestamptz not null default now(),
 check ((version is null) = (status = 'removed'))
);
alter table communityhub_private.event_covers enable row level security;
revoke all on communityhub_private.event_covers from public,anon,authenticated;

create function communityhub_private.can_manage_event_cover(p_event_id uuid,p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
   select 1 from public.events e
   join public.user_roles r on r.user_id=p_actor
   where e.id=p_event_id and (
     r.role='admin'
     or (r.role='organizer' and e.organizer_id=p_actor and e.external_organizer is null)
   )
 );
$$;
revoke all on function communityhub_private.can_manage_event_cover(uuid,uuid) from public,anon,authenticated;

create function public.can_manage_event_cover(p_event_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select communityhub_private.can_manage_event_cover(p_event_id,auth.uid());
$$;
revoke all on function public.can_manage_event_cover(uuid) from public,anon,authenticated;
grant execute on function public.can_manage_event_cover(uuid) to authenticated;

-- A replacement series inherits its predecessor's cover until explicitly replaced or removed.
create function communityhub_private.resolve_event_cover(p_event_id uuid)
returns setof communityhub_private.event_covers language sql stable set search_path='' as $$
 with recursive subjects(id,depth) as (
   select coalesce(series_id,id),0 from public.events where id=p_event_id
   union all
   select s.continues_series,d.depth+1 from subjects d
     join public.event_series s on s.id=d.id where s.continues_series is not null
 )
 select c.* from subjects d join communityhub_private.event_covers c on c.subject_id=d.id
 order by d.depth limit 1;
$$;
revoke all on function communityhub_private.resolve_event_cover(uuid) from public,anon,authenticated;

-- Only the trusted upload route can register an asset after re-encoding it.
create function public.save_event_cover(p_event_id uuid,p_actor uuid,p_version uuid,p_source_note text)
returns void language plpgsql security definer set search_path='' as $$
declare e public.events;
begin
 select * into e from public.events where id=p_event_id for update;
 if not found or not communityhub_private.can_manage_event_cover(p_event_id,p_actor)
 then raise exception 'Event cover access denied.';end if;
 if p_version is not null and (p_source_note is null or length(btrim(p_source_note)) not between 1 and 1000)
 then raise exception 'Provide the photograph source and your permission to use it.';end if;
 insert into communityhub_private.event_covers(subject_id,event_id,version,uploader_id,source_note,status)
 values(coalesce(e.series_id,e.id),e.id,p_version,p_actor,left(btrim(p_source_note),1000),
   case when p_version is null then 'removed' else 'pending' end)
 on conflict(subject_id) do update set event_id=excluded.event_id,version=excluded.version,
   uploader_id=excluded.uploader_id,source_note=excluded.source_note,status=excluded.status,updated_at=now();
end;$$;
revoke all on function public.save_event_cover(uuid,uuid,uuid,text) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
  grant execute on function public.save_event_cover(uuid,uuid,uuid,text) to service_role;
 end if;
end $$;

-- Public payloads contain only a version for covers eligible for the current viewer.
create function public.event_cover_versions(p_event_ids uuid[])
returns table(event_id uuid,version uuid) language sql stable security definer set search_path='' as $$
 select e.id,c.version from public.events e
 cross join lateral communityhub_private.resolve_event_cover(e.id) c
 where e.id=any(p_event_ids) and e.status='approved'
   and (c.status='public' or (c.status='signed_in' and auth.uid() is not null));
$$;
revoke all on function public.event_cover_versions(uuid[]) from public,anon,authenticated;
grant execute on function public.event_cover_versions(uuid[]) to anon,authenticated;

-- This same decision is repeated on every image request, including revalidation.
create function public.event_cover_access(p_event_id uuid,p_version uuid,p_review boolean default false)
returns text language sql stable security definer set search_path='' as $$
 select c.status from public.events e
 cross join lateral communityhub_private.resolve_event_cover(e.id) c
 where e.id=p_event_id and c.version=p_version and (
   (p_review and communityhub_private.can_manage_event_cover(e.id,auth.uid()))
   or (not p_review and e.status='approved'
     and (c.status='public' or (c.status='signed_in' and auth.uid() is not null)))
 );
$$;
revoke all on function public.event_cover_access(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.event_cover_access(uuid,uuid,boolean) to anon,authenticated;

create function public.event_cover_for_editor(p_event_id uuid)
returns table(version uuid,status text) language sql stable security definer set search_path='' as $$
 select c.version,c.status from communityhub_private.resolve_event_cover(p_event_id) c
 where communityhub_private.can_manage_event_cover(p_event_id,auth.uid()) and c.version is not null;
$$;
revoke all on function public.event_cover_for_editor(uuid) from public,anon,authenticated;
grant execute on function public.event_cover_for_editor(uuid) to authenticated;

create function public.pending_event_covers()
returns table(event_id uuid,title text,version uuid,source_note text)
language sql stable security definer set search_path='' as $$
 select e.id,e.title,c.version,c.source_note from communityhub_private.event_covers c
 join public.events e on e.id=c.event_id where communityhub_private.is_admin() and c.status='pending'
 order by c.updated_at;
$$;
revoke all on function public.pending_event_covers() from public,anon,authenticated;
grant execute on function public.pending_event_covers() to authenticated;

create function public.review_event_cover(p_event_id uuid,p_version uuid,p_status text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not communityhub_private.is_admin() then raise exception 'Administrator access required.';end if;
 if p_status is null or p_status not in ('public','signed_in','rejected') then raise exception 'Invalid review decision.';end if;
 update communityhub_private.event_covers set status=p_status,updated_at=now()
 where event_id=p_event_id and version=p_version and status='pending';
 if not found then raise exception 'This cover has already changed.';end if;
 insert into public.moderation_actions(actor_id,target_id,action,reason)
 values(auth.uid(),p_event_id,'event_cover_review',p_status || ' · ' || p_version::text);
end;$$;
revoke all on function public.review_event_cover(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.review_event_cover(uuid,uuid,text) to authenticated;
commit;
