begin;
set local lock_timeout = '5s';

-- The validated template save records permission and events.updated_at in the
-- same transaction. Pin to that snapshot's confirmation, including when a
-- later single-occurrence edit adds a newer confirmation to the template row.
create function communityhub_private.series_template_permission(p_series public.event_series)
returns setof communityhub_private.event_listing_permissions
language sql stable set search_path='' as $$
 select p.* from communityhub_private.event_listing_permissions p
 where p.event_id=p_series.template_id
   and p.event_id=(p_series.template_data->>'id')::uuid
   and p_series.id=(p_series.template_data->>'series_id')::uuid
   and p.confirmed_at=(p_series.template_data->>'updated_at')::timestamptz
 order by p.id limit 1;
$$;
revoke all on function communityhub_private.series_template_permission(public.event_series)
from public,anon,authenticated;

create or replace function public.extend_event_series(p_series_id uuid) returns integer
 language plpgsql security definer set search_path='' as $$
declare s public.event_series; template public.events; slot timestamp; finish timestamp;
 permission communityhub_private.event_listing_permissions; occurrence_id uuid;
 next_start timestamptz; next_end timestamptz; added integer:=0; horizon date;
begin
 select * into s from public.event_series where id=p_series_id for update;
 if not found or not(communityhub_private.is_organizer() and s.organizer_id=auth.uid() or communityhub_private.is_admin()) then raise exception 'Series access denied.';end if;
 if s.status='cancelled' then raise exception 'Series is cancelled.';end if;
 select * into template from jsonb_populate_record(null::public.events,s.template_data);
 if template.external_organizer is not null then
  if not communityhub_private.is_admin() then raise exception 'Administrator access required for external listings.';end if;
  select * into permission from communityhub_private.series_template_permission(s);
  if permission.id is null then raise exception 'External listings require a publication permission confirmation.';end if;
 end if;
 horizon:=greatest(current_date,s.local_start::date)+180;
 for slot in select local_start from communityhub_private.recurrence_dates(s.local_start,s.rule,horizon) loop
  if exists(select 1 from public.events where series_id=s.id and scheduled_local=slot) or slot::date<current_date or (s.cancelled_from is not null and slot>=s.cancelled_from) then continue;end if;
  if (select count(*) from public.events where series_id=s.id and scheduled_local::date>=current_date)>=180 then exit;end if;
  finish:=slot+s.time_shift+(s.local_end-s.local_start);
  next_start:=communityhub_private.recurrence_instant(slot+s.time_shift,s.timezone);
  next_end:=communityhub_private.recurrence_instant(finish,s.timezone);
  if next_start<=now() then continue;end if;
  insert into public.events(organizer_id,title,description,category,starts_at,ends_at,timezone,location_name,address,latitude,longitude,capacity,status,registration_mode,external_organizer,external_organization,external_website,external_contact,location_zip,series_id,scheduled_local,recurrence_summary)
  values(s.organizer_id,template.title,template.description,template.category,next_start,next_end,s.timezone,template.location_name,template.address,template.latitude,template.longitude,template.capacity,s.status,template.registration_mode,template.external_organizer,template.external_organization,template.external_website,template.external_contact,template.location_zip,s.id,slot,template.recurrence_summary)
  on conflict(series_id,scheduled_local) do nothing returning id into occurrence_id;
  if occurrence_id is not null then
   if template.external_organizer is not null then
    insert into communityhub_private.event_listing_permissions(event_id,confirmed_by,confirmed_at)
    values(occurrence_id,permission.confirmed_by,permission.confirmed_at);
   end if;
   added:=added+1;
  end if;
 end loop;
 update public.event_series set generated_through=horizon where id=s.id;
 return added;
end;$$;
-- Recover only upcoming clones matching the confirmed template's listing
-- details. Scope changes or exceptions that cannot be matched require review
-- and explicit reconfirmation through the existing editor.
insert into communityhub_private.event_listing_permissions(event_id,confirmed_by,confirmed_at)
select e.id,p.confirmed_by,p.confirmed_at
from public.event_series s
cross join lateral communityhub_private.series_template_permission(s) p
cross join lateral jsonb_populate_record(null::public.events,s.template_data) t
join public.events e on e.series_id=t.series_id
where e.organizer_id=s.organizer_id and e.external_organizer is not null and e.scheduled_local is not null
  and e.starts_at>now() and e.status in ('pending','approved') and e.created_at>=p.confirmed_at
  and row(e.title,e.description,e.category,e.timezone,e.location_name,e.address,
          e.latitude,e.longitude,e.capacity,e.registration_mode,e.external_organizer,e.external_organization,
          e.external_website,e.external_contact,e.location_zip)
      is not distinct from
      row(t.title,t.description,t.category,t.timezone,t.location_name,t.address,
          t.latitude,t.longitude,t.capacity,t.registration_mode,t.external_organizer,t.external_organization,
          t.external_website,t.external_contact,t.location_zip)
  and not exists(select 1 from communityhub_private.event_listing_permissions existing where existing.event_id=e.id);

commit;
