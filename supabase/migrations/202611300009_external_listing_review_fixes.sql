begin;
set local lock_timeout = '5s';

-- This follows 008 so projects that already applied it can take the same fix.
create or replace function public.event_availability(p_event_id uuid) returns integer
 language plpgsql stable security definer set search_path = '' as $$
declare
 event_row public.events;
begin
 select * into event_row from public.events where id = p_event_id;
 if not found or (
  event_row.status = 'approved'
  or event_row.organizer_id = auth.uid()
  or communityhub_private.is_admin()
 ) is not true then
  raise exception 'Event unavailable.';
 end if;
 if event_row.registration_mode = 'view_only' then
  return null;
 end if;
 return greatest(0, event_row.capacity - (
  select count(*)::integer from public.registrations
   where event_id = event_row.id and status = 'registered'
 ));
end;
$$;

-- Use one authorization test and one denial for private, missing and external events.
create or replace function public.event_registrants(p_event_id uuid)
 returns table(registration_id uuid,user_id uuid,display_name text,status text)
 language plpgsql stable security definer set search_path = '' as $$
begin
 if not (
  communityhub_private.is_admin()
  or (communityhub_private.is_organizer() and exists (
   select 1 from public.events
    where id = p_event_id and organizer_id = auth.uid() and external_organizer is null
  ))
 ) then
  raise exception 'You cannot view these registrations.';
 end if;
 return query select r.id,r.user_id,p.display_name,r.status
  from public.registrations r join public.profiles p on p.id = r.user_id
  where r.event_id = p_event_id order by r.created_at;
end;
$$;

-- The creator of an external listing is an administrative contact, not its host.
-- A current admin can reapprove it after the creator loses their role.
create or replace function public.review_event(p_event_id uuid,p_approve boolean,p_reason text default '')
 returns void language plpgsql security definer set search_path = '' as $$
declare
 event_row public.events;
begin
 if not communityhub_private.is_admin() then
  raise exception 'Administrator access required.';
 end if;
 select * into event_row from public.events where id = p_event_id for update;
 if not found or event_row.status <> 'pending' then
  raise exception 'No pending event found.';
 end if;
 if p_approve then
  if event_row.starts_at <= now() then
   raise exception 'Event needs a future date.';
  end if;
  if event_row.external_organizer is not null then
   if not exists (
    select 1 from communityhub_private.event_listing_permissions
     where event_id = event_row.id
   ) then
    raise exception 'External listings require a publication permission confirmation.';
   end if;
  elsif not exists (
   select 1 from public.user_roles
    where user_id = event_row.organizer_id and role in ('organizer','admin')
  ) then
   raise exception 'Event needs an authorized organizer.';
  end if;
 end if;
 update public.events set status = case when p_approve then 'approved' else 'rejected' end,
  updated_at = now() where id = event_row.id;
 insert into public.moderation_actions(actor_id,target_id,action,reason)
  values(auth.uid(),event_row.id,case when p_approve then 'event_approved' else 'event_rejected' end,left(p_reason,2000));
end;
$$;
create or replace function public.cancel_event(p_event_id uuid) returns void
 language plpgsql security definer set search_path='' as $$
declare e public.events;begin
 select * into e from public.events where id=p_event_id for update;
 if not found or not(communityhub_private.is_admin() or (e.external_organizer is null and e.organizer_id=auth.uid() and communityhub_private.is_organizer())) then raise exception 'Not authorized to cancel this event.';end if;
 if e.ends_at<=now() then raise exception 'Completed events cannot be cancelled.';end if;
 update public.events set status='cancelled',updated_at=now() where id=e.id;
end;$$;

create or replace function public.verify_attendance(p_event_id uuid,p_user_id uuid,p_volunteer_minutes integer) returns void
 language plpgsql security definer set search_path='' as $$
declare e public.events;r public.registrations;a uuid;minutes integer;begin
 select * into e from public.events where id=p_event_id for update;
 if not found or not(communityhub_private.is_admin() or (e.external_organizer is null and e.organizer_id=auth.uid() and communityhub_private.is_organizer())) then raise exception 'Not authorized to verify attendance.';end if;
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

commit;
