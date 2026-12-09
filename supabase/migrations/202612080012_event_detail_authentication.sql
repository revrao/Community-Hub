begin;
set local lock_timeout = '5s';

-- The view owner's access is needed to read the private source. The explicit
-- projection and visibility predicate are the anonymous access boundary.
create view public.event_previews with (security_barrier = true) as
select id, title, category, starts_at, ends_at, timezone,
       round(latitude::numeric, 1)::double precision as latitude,
       round(longitude::numeric, 1)::double precision as longitude
from public.events
where status = 'approved' and ends_at > now();

revoke all on public.event_previews from public, anon, authenticated;
grant select on public.event_previews to anon, authenticated;

revoke select on public.events, public.event_list from public, anon;
revoke execute on function public.event_organizer_name(uuid),
  public.event_availability(uuid) from public, anon;

-- Keep signed-in RLS behavior, including organizer/admin and registration history.
alter policy events_visible on public.events to authenticated;
commit;
