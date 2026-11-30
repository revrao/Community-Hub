begin;
set local lock_timeout='5s';
-- Apply once after migrations 001–007. A duplicate column fails the transaction
-- before the migration can change any existing definitions or data.
alter table public.events add column registration_mode text not null default 'communityhub' check(registration_mode in ('communityhub','view_only')),
 add column external_organizer text check(length(btrim(external_organizer)) between 1 and 160),
 add column external_organization text check(length(btrim(external_organization)) between 1 and 160),
 add column external_website text, add column external_contact text;
create table communityhub_private.event_listing_permissions (
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events(id),
 confirmed_by uuid not null references public.profiles(id),confirmed_at timestamptz not null default now()
);
alter table communityhub_private.event_listing_permissions enable row level security;
create policy event_listing_permissions_no_client_access
 on communityhub_private.event_listing_permissions as restrictive
 for all to anon,authenticated using (false) with check (false);
revoke all on communityhub_private.event_listing_permissions from public,anon,authenticated;
create function public.save_event_with_details(p_event_id uuid,p_title text,p_description text,p_category text,p_starts_at timestamptz,p_ends_at timestamptz,p_timezone text,p_location_name text,p_address text,p_latitude double precision,p_longitude double precision,p_capacity integer,p_registration_mode text default null,p_external_organizer text default null,p_external_organization text default null,p_external_website text default null,p_external_contact text default null,p_permission_confirmed boolean default false) returns uuid
 language plpgsql security definer set search_path='' as $$
declare e public.events; result uuid;begin
 p_registration_mode:=coalesce(p_registration_mode,case when p_external_organizer is null then 'communityhub' else 'view_only' end);
 if p_registration_mode not in ('communityhub','view_only') or p_registration_mode is null then raise exception 'Choose a registration mode.';end if;
 if p_external_organizer is not null and not communityhub_private.is_admin() then raise exception 'Administrator access required for external listings.';end if;
 if p_external_organizer is not null and (not coalesce(p_permission_confirmed,false) or length(btrim(p_external_organizer)) not between 1 and 160 or length(btrim(coalesce(p_external_organization,''))) not between 1 and 160) then raise exception 'Organizer, organization and permission confirmation are required.';end if;
 if p_external_organizer is null and (p_external_organization is not null or p_external_contact is not null) then raise exception 'External organizer required.';end if;
 if p_external_website is not null and (length(p_external_website)>500 or p_external_website !~ '^https://[^[:space:]]+$') then raise exception 'Use a valid HTTPS website.';end if;
 if length(coalesce(p_external_contact,''))>500 then raise exception 'Public contact is too long.';end if;

 if not communityhub_private.is_organizer() then raise exception 'Approved organizer access is required.';end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception 'Choose a valid IANA timezone.';end if;
 if p_starts_at<=now() then raise exception 'Choose a future start date.';end if;
 if p_event_id is null then
 insert into public.events(organizer_id,title,description,category,starts_at,ends_at,timezone,location_name,address,latitude,longitude,capacity)
 values(auth.uid(),btrim(p_title),btrim(p_description),p_category,p_starts_at,p_ends_at,p_timezone,btrim(p_location_name),btrim(p_address),p_latitude,p_longitude,p_capacity) returning id into result;
 else
 select * into e from public.events where id=p_event_id for update;
 if not found or not(e.organizer_id=auth.uid() or (communityhub_private.is_admin() and e.external_organizer is not null)) then raise exception 'You can only edit your own events.';end if;
 if e.external_organizer is not null and not communityhub_private.is_admin() then raise exception 'Administrator access required.';end if;
 if e.external_organizer is not null and p_external_organizer is null then raise exception 'Retain external organizer attribution.';end if;
 if e.status='cancelled' or e.starts_at<=now() then raise exception 'This event can no longer be edited.';end if;
 if p_capacity<(select count(*) from public.registrations where event_id=e.id and status='registered') then raise exception 'Capacity cannot be lower than current registrations.';end if;
 update public.events set title=btrim(p_title),description=btrim(p_description),category=p_category,starts_at=p_starts_at,ends_at=p_ends_at,timezone=p_timezone,location_name=btrim(p_location_name),address=btrim(p_address),latitude=p_latitude,longitude=p_longitude,capacity=p_capacity,status='pending',updated_at=now() where id=e.id returning id into result;
 end if;
 if p_registration_mode='view_only' and exists(select 1 from public.registrations where event_id=result) then raise exception 'Events with registration history must retain CommunityHub registration.';end if;
 update public.events set registration_mode=p_registration_mode,external_organizer=nullif(btrim(p_external_organizer),''),external_organization=nullif(btrim(p_external_organization),''),external_website=nullif(btrim(p_external_website),''),external_contact=nullif(btrim(p_external_contact),'') where id=result;
 if p_external_organizer is not null then insert into communityhub_private.event_listing_permissions(event_id,confirmed_by) values(result,auth.uid());end if;
 return result;
end;$$;
revoke all on function public.save_event_with_details(uuid,text,text,text,timestamptz,timestamptz,text,text,text,double precision,double precision,integer,text,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.save_event_with_details(uuid,text,text,text,timestamptz,timestamptz,text,text,text,double precision,double precision,integer,text,text,text,text,text,boolean) to authenticated;

-- Keep the existing RPC identity, named parameters and grants for deployed
-- clients. A legacy edit must preserve registration mode and website and
-- cannot bypass the publication attestation for an external listing.
create or replace function public.save_event(
 p_event_id uuid,p_title text,p_description text,p_category text,
 p_starts_at timestamptz,p_ends_at timestamptz,p_timezone text,
 p_location_name text,p_address text,p_latitude double precision,
 p_longitude double precision,p_capacity integer
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 saved_event public.events;
begin
 if not communityhub_private.is_organizer() then
  raise exception 'Approved organizer access is required.';
 end if;
 if p_event_id is not null then
  -- Serialize the metadata read with event edits and registrations.
  select * into saved_event from public.events
   where id=p_event_id and organizer_id=auth.uid() for update;
  if not found then raise exception 'You can only edit your own events.';end if;
  if saved_event.external_organizer is not null then
   raise exception 'Use the updated organizer form to edit external listings.';
  end if;
 end if;
 return public.save_event_with_details(
  p_event_id,p_title,p_description,p_category,p_starts_at,p_ends_at,p_timezone,
  p_location_name,p_address,p_latitude,p_longitude,p_capacity,
  p_registration_mode=>saved_event.registration_mode,
  p_external_website=>saved_event.external_website
 );
end;$$;

create or replace function public.register_for_event(p_event_id uuid) returns void
 language plpgsql security definer set search_path='' as $$
declare e public.events;begin
 if auth.uid() is null then raise exception 'Please sign in to register.';end if;
 select * into e from public.events where id=p_event_id for update;
 if not found or e.status<>'approved' then raise exception 'This event is not accepting registrations.';end if;
 if e.registration_mode='view_only' then raise exception 'Registration is not available through CommunityHub.';end if;
 if e.starts_at<=now() then raise exception 'Registration has closed for this event.';end if;
 if exists(select 1 from public.registrations where event_id=e.id and user_id=auth.uid() and status='registered') then return;end if;
 if (select count(*) from public.registrations where event_id=e.id and status='registered')>=e.capacity then raise exception 'This event is full.';end if;
 insert into public.registrations(event_id,user_id) values(e.id,auth.uid())
 on conflict(event_id,user_id) do update set status='registered',created_at=now();
end;$$;
create or replace function public.event_availability(p_event_id uuid) returns integer
 language plpgsql stable security definer set search_path='' as $$
declare e public.events;begin
 select * into e from public.events where id=p_event_id;
 if not found or not (e.status='approved' or e.organizer_id=auth.uid() or communityhub_private.is_admin()) then raise exception 'Event unavailable.';end if;
 if e.registration_mode='view_only' then return null;end if;
 return greatest(0,e.capacity-(select count(*)::integer from public.registrations where event_id=e.id and status='registered'));
end;$$;
create or replace view public.event_list with (security_invoker=true) as select e.id,e.organizer_id,e.title,e.description,e.category,e.starts_at,e.ends_at,e.timezone,e.location_name,e.address,e.latitude,e.longitude,e.capacity,e.status,e.created_at,e.updated_at,
 coalesce(e.external_organizer,public.event_organizer_name(e.id)) as organizer_name,
 e.registration_mode,e.external_organizer,e.external_organization,e.external_website,e.external_contact from public.events e;
create function public.withdraw_external_event(p_event_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not communityhub_private.is_admin() then raise exception 'Administrator access required.';end if;
 update public.events set status='cancelled',updated_at=now() where id=p_event_id and external_organizer is not null;
 if not found then raise exception 'External listing not found.';end if;
end;$$;
revoke all on function public.withdraw_external_event(uuid) from public,anon,authenticated;
grant execute on function public.withdraw_external_event(uuid) to authenticated;
create or replace function public.cancel_event(p_event_id uuid) returns void
 language plpgsql security definer set search_path='' as $$
declare e public.events;begin
 select * into e from public.events where id=p_event_id for update;
 if e.external_organizer is not null and not communityhub_private.is_admin() then raise exception 'Administrator access required.';end if;
 if not found or not(communityhub_private.is_admin() or (e.organizer_id=auth.uid() and communityhub_private.is_organizer())) then raise exception 'Not authorized to cancel this event.';end if;
 if e.ends_at<=now() then raise exception 'Completed events cannot be cancelled.';end if;
 update public.events set status='cancelled',updated_at=now() where id=e.id;
end;$$;
create or replace function public.event_registrants(p_event_id uuid) returns table(registration_id uuid,user_id uuid,display_name text,status text)
 language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select 1 from public.events where id=p_event_id and external_organizer is not null) and not communityhub_private.is_admin() then raise exception 'Administrator access required.';end if;
 if not(communityhub_private.is_admin() or (communityhub_private.is_organizer() and exists(select 1 from public.events where id=p_event_id and organizer_id=auth.uid()))) then raise exception 'You cannot view these registrations.';end if;
 return query select r.id,r.user_id,p.display_name,r.status from public.registrations r join public.profiles p on p.id=r.user_id where r.event_id=p_event_id order by r.created_at;
end;$$;
create or replace function public.verify_attendance(p_event_id uuid,p_user_id uuid,p_volunteer_minutes integer) returns void
 language plpgsql security definer set search_path='' as $$
declare e public.events;r public.registrations;a uuid;minutes integer;begin
 select * into e from public.events where id=p_event_id for update;
 if e.external_organizer is not null and not communityhub_private.is_admin() then raise exception 'Administrator access required.';end if;
 if not found or not(communityhub_private.is_admin() or (e.organizer_id=auth.uid() and communityhub_private.is_organizer())) then raise exception 'Not authorized to verify attendance.';end if;
 if e.registration_mode='view_only' then raise exception 'View-only events do not support attendance verification.';end if;
 if auth.uid()=p_user_id then raise exception 'You cannot verify your own attendance.';end if;
 if e.status<>'approved' or e.ends_at>now() then raise exception 'Attendance can only be verified after an approved event ends.';end if;
 select * into r from public.registrations where event_id=e.id and user_id=p_user_id and status='registered';
 if not found then raise exception 'Only registered participants can be verified.';end if;
 if exists(select 1 from public.attendance where event_id=e.id and user_id=p_user_id) then return;end if;
 minutes=case when e.category='volunteering' then p_volunteer_minutes else 0 end;
 if minutes is null or minutes<0 or minutes>floor(extract(epoch from(e.ends_at-e.starts_at))/60) then raise exception 'Volunteer minutes must fit within the event duration.';end if;
 insert into public.attendance(event_id,user_id,registration_id,verified_by,volunteer_minutes) values(e.id,p_user_id,r.id,auth.uid(),minutes) returning id into a;
 insert into public.point_transactions(user_id,attendance_id,points) values(p_user_id,a,case when e.category='volunteering' then 50 else 10 end);
end;$$;
create or replace function public.event_organizer_name(p_event_id uuid) returns text
 language sql stable security definer set search_path='' as $$
 select coalesce(e.external_organizer,p.display_name) from public.events e join public.profiles p on p.id=e.organizer_id
 where e.id=p_event_id and (e.status='approved' or e.organizer_id=auth.uid() or communityhub_private.is_admin());
$$;
-- Attendance history remains visible to the participant/admin, not a demoted external-listing creator.
alter policy attendance_view on public.attendance using(user_id=(select auth.uid()) or (select communityhub_private.is_admin()) or ((select communityhub_private.is_organizer()) and exists(select 1 from public.events where id=event_id and organizer_id=(select auth.uid()) and external_organizer is null)));

-- Shared durable quota across serverless instances; only authenticated organizers can consume it.
create table communityhub_private.location_lookup_limits(user_id uuid primary key references public.profiles(id),window_start timestamptz not null,requests integer not null);
alter table communityhub_private.location_lookup_limits enable row level security;
create policy location_lookup_limits_no_client_access
 on communityhub_private.location_lookup_limits as restrictive
 for all to anon,authenticated using (false) with check (false);
revoke all on communityhub_private.location_lookup_limits from public,anon,authenticated;
create function public.consume_location_lookup() returns boolean language plpgsql security definer set search_path='' as $$
declare used integer;begin
 if not communityhub_private.is_organizer() then raise exception 'Approved organizer access required.';end if;
 insert into communityhub_private.location_lookup_limits as q(user_id,window_start,requests) values(auth.uid(),now(),1)
 on conflict(user_id) do update set window_start=case when q.window_start<=now()-interval '5 minutes' then now() else q.window_start end,
 requests=case when q.window_start<=now()-interval '5 minutes' then 1 else least(q.requests+1,11) end returning requests into used;
 return used<=10;
end;$$;
revoke all on function public.consume_location_lookup() from public,anon,authenticated;
grant execute on function public.consume_location_lookup() to authenticated;
commit;
