begin;
set local lock_timeout = '5s';

-- A ZIP identifies an approximate location even if its pin was adjusted.
-- NULL preserves the existing address/pin behavior.
alter table public.events add column location_zip text
 check (location_zip is null or (
  location_zip ~ '^[0-9]{5}$'
  and right(address, 9) = 'ZIP ' || location_zip
 ));

-- Older deployed writers can still replace the address. In that case the ZIP
-- must be cleared, since those callers cannot attest to a new ZIP location.
create function communityhub_private.clear_zip_on_address_change() returns trigger
 language plpgsql set search_path = '' as $$
begin
 if new.address is distinct from old.address then
  new.location_zip := null;
 end if;
 return new;
end;
$$;
create trigger clear_zip_on_address_change before update of address on public.events
 for each row execute function communityhub_private.clear_zip_on_address_change();

create function public.save_event_with_location(
 p_event_id uuid,p_title text,p_description text,p_category text,
 p_starts_at timestamptz,p_ends_at timestamptz,p_timezone text,p_location_name text,
 p_address text,p_latitude double precision,p_longitude double precision,p_capacity integer,
 p_location_zip text default null,p_registration_mode text default null,
 p_external_organizer text default null,p_external_organization text default null,
 p_external_website text default null,p_external_contact text default null,
 p_permission_confirmed boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare saved_id uuid;
begin
 if p_location_zip is not null and (
  p_location_zip !~ '^[0-9]{5}$'
  or right(btrim(coalesce(p_address, '')), 9) <> 'ZIP ' || p_location_zip
 ) then
  raise exception 'Choose a valid five-digit ZIP location.';
 end if;
 -- All existing role, ownership, approval and registration checks run here.
 saved_id := public.save_event_with_details(
  p_event_id,p_title,p_description,p_category,p_starts_at,p_ends_at,p_timezone,
  p_location_name,p_address,p_latitude,p_longitude,p_capacity,p_registration_mode,
  p_external_organizer,p_external_organization,p_external_website,p_external_contact,
  p_permission_confirmed
 );
 update public.events set location_zip = p_location_zip where id = saved_id;
 return saved_id;
end;
$$;
revoke all on function public.save_event_with_location(uuid,text,text,text,timestamptz,timestamptz,text,text,text,double precision,double precision,integer,text,text,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.save_event_with_location(uuid,text,text,text,timestamptz,timestamptz,text,text,text,double precision,double precision,integer,text,text,text,text,text,text,boolean) to authenticated;

create or replace view public.event_list with (security_invoker=true) as select e.id,e.organizer_id,e.title,e.description,e.category,e.starts_at,e.ends_at,e.timezone,e.location_name,e.address,e.latitude,e.longitude,e.capacity,e.status,e.created_at,e.updated_at,
 coalesce(e.external_organizer,public.event_organizer_name(e.id)) as organizer_name,
 e.registration_mode,e.external_organizer,e.external_organization,e.external_website,e.external_contact,e.location_zip from public.events e;
commit;
