begin;
set local lock_timeout = '5s';

create table public.event_series (
 id uuid primary key default gen_random_uuid(),
 organizer_id uuid not null references public.profiles(id),
 continues_series uuid references public.event_series(id),
 rule jsonb not null,
 local_start timestamp not null,
 local_end timestamp not null,
 timezone text not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled')),
 generated_through date,
 template_id uuid,
 template_data jsonb,
 time_shift interval not null default interval '0',
 cancelled_from timestamp,
 created_at timestamptz not null default now()
);
alter table public.event_series enable row level security;
revoke all on public.event_series from public,anon,authenticated;
grant select on public.event_series to authenticated;
create policy series_management on public.event_series for select to authenticated
 using (communityhub_private.is_admin() or (organizer_id=auth.uid() and communityhub_private.is_organizer()));
alter table public.events add column series_id uuid references public.event_series(id),
 add column scheduled_local timestamp,
 add column recurrence_summary text;
create unique index event_occurrence_slot on public.events(series_id,scheduled_local);
create index event_series_upcoming on public.events(series_id,starts_at) where status='approved';

-- Calendar dates are enumerated in local time. Missing monthly dates are skipped.
create function communityhub_private.recurrence_dates(p_start timestamp,p_rule jsonb,p_through date)
 returns table(local_start timestamp) language plpgsql immutable set search_path='' as $$
declare frequency text:=p_rule->>'frequency'; step integer; ending text:=p_rule->>'ending';
 limit_count integer; until_date date; d date; matched boolean; seen integer:=0;
 delta integer; month_delta integer; weekdays jsonb:=p_rule->'weekdays';
begin
 step:=(p_rule->>'interval')::integer;
 if frequency not in ('daily','weekly','monthly') or step is null or step not between 1 and 12
  or ending is null or ending not in ('count','until','open') then raise exception 'Invalid recurrence settings.';end if;
 if frequency='weekly' and (jsonb_typeof(weekdays) is distinct from 'array' or jsonb_array_length(weekdays) not between 1 and 7
  or exists(select 1 from jsonb_array_elements_text(weekdays) w where w !~ '^[0-6]$')) then raise exception 'Select weekdays.';end if;
 if frequency='monthly' and coalesce(p_rule->>'monthly','date') not in ('date','ordinal') then raise exception 'Invalid monthly pattern.';end if;
 if ending='count' then
  limit_count:=(p_rule->>'count')::integer;
  if limit_count is null or limit_count not between 1 and 180 then raise exception 'Choose 1–180 occurrences.';end if;
 elsif ending='until' then
  until_date:=(p_rule->>'until')::date;
  if until_date is null or until_date<p_start::date or until_date>p_start::date+interval '5 years' then raise exception 'Choose an end date within five years.';end if;
 end if;
 if p_through>p_start::date+interval '5 years' then raise exception 'Series horizon exceeds five years. Create a new series.';end if;
 for d in select generate_series(p_start::date,least(p_through,coalesce(until_date,p_through)),interval '1 day')::date loop
  delta:=d-p_start::date;
  month_delta:=(extract(year from d)::integer-extract(year from p_start)::integer)*12+extract(month from d)::integer-extract(month from p_start)::integer;
  matched:=case frequency when 'daily' then delta%step=0
   when 'weekly' then ((d-date_trunc('week',p_start)::date)/7)%step=0 and weekdays @> to_jsonb(extract(dow from d)::integer)
   when 'monthly' then month_delta%step=0 and case when p_rule->>'monthly'='ordinal'
     then extract(dow from d)=extract(dow from p_start) and (extract(day from d)::integer-1)/7=(extract(day from p_start)::integer-1)/7
     else extract(day from d)=extract(day from p_start) end else false end;
  if matched then
   seen:=seen+1;
   if seen>coalesce(limit_count,2147483647) then return;end if;
   local_start:=d+p_start::time;return next;
  end if;
 end loop;
end;$$;
revoke all on function communityhub_private.recurrence_dates(timestamp,jsonb,date) from public,anon,authenticated;

create function communityhub_private.recurrence_instant(p_local timestamp,p_zone text)
 returns timestamptz language plpgsql stable set search_path='' as $$
declare instant timestamptz:=p_local at time zone p_zone;
begin
 if instant at time zone p_zone<>p_local or exists(
  select 1 from generate_series(-120,120,30) m
  where m<>0 and (instant+make_interval(mins=>m)) at time zone p_zone=p_local
 ) then raise exception 'Schedule contains an invalid or ambiguous local time. Choose a different time.';end if;
 return instant;
end;$$;
revoke all on function communityhub_private.recurrence_instant(timestamp,text) from public,anon,authenticated;

create function public.extend_event_series(p_series_id uuid) returns integer
 language plpgsql security definer set search_path='' as $$
declare s public.event_series; template public.events; slot timestamp; finish timestamp;
 next_start timestamptz; next_end timestamptz; added integer:=0; horizon date;
begin
 select * into s from public.event_series where id=p_series_id for update;
 if not found or not(communityhub_private.is_organizer() and s.organizer_id=auth.uid() or communityhub_private.is_admin()) then raise exception 'Series access denied.';end if;
 if s.status='cancelled' then raise exception 'Series is cancelled.';end if;
 select * into template from jsonb_populate_record(null::public.events,s.template_data);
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
  on conflict(series_id,scheduled_local) do nothing;
  added:=added+1;
 end loop;
 update public.event_series set generated_through=horizon where id=s.id;
 return added;
end;$$;
revoke all on function public.extend_event_series(uuid) from public,anon,authenticated;
grant execute on function public.extend_event_series(uuid) to authenticated;

-- A single transaction creates the template, series and initial occurrences.
create function public.save_recurring_event(p_values jsonb,p_rule jsonb) returns uuid
 language plpgsql security definer set search_path='' as $$
declare event_id uuid; series uuid; first_start timestamp; first_end timestamp; zone text:=p_values->>'p_timezone'; summary text;
begin
 if not communityhub_private.is_organizer() then raise exception 'Organizer access required.';end if;
 first_start:=(p_values->>'p_starts_at')::timestamptz at time zone zone;
 first_end:=(p_values->>'p_ends_at')::timestamptz at time zone zone;
 if p_values ? 'p_local_start' and first_start<>(p_values->>'p_local_start')::timestamp or p_values ? 'p_local_end' and first_end<>(p_values->>'p_local_end')::timestamp then raise exception 'Choose a valid local time in the selected timezone.';end if;
 perform communityhub_private.recurrence_instant(first_start,zone);
 perform communityhub_private.recurrence_instant(first_end,zone);
 if not exists(select 1 from communityhub_private.recurrence_dates(first_start,p_rule,first_start::date) where local_start=first_start) then raise exception 'First date must match the selected weekdays.';end if;
 summary:=case p_rule->>'frequency'
 when 'daily' then case when p_rule->>'interval'='1' then 'Daily' else 'Every '||(p_rule->>'interval')||' days' end
 when 'weekly' then case when p_rule->>'interval'='1' then 'Weekly' else 'Every '||(p_rule->>'interval')||' weeks' end ||' on '||
  (select string_agg((array['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'])[value::integer+1],', ' order by value::integer) from jsonb_array_elements_text(p_rule->'weekdays'))
 else case when p_rule->>'interval'='1' then 'Monthly' else 'Every '||(p_rule->>'interval')||' months' end ||
 case when p_rule->>'monthly'='ordinal' then ' on the '||(array['first','second','third','fourth','fifth'])[(extract(day from first_start)::integer-1)/7+1]||' '||trim(to_char(first_start,'Day'))
 else ' on day '||extract(day from first_start)::integer end end;
 event_id:=public.save_event_with_location(null,p_values->>'p_title',p_values->>'p_description',p_values->>'p_category',
 (p_values->>'p_starts_at')::timestamptz,(p_values->>'p_ends_at')::timestamptz,zone,
 p_values->>'p_location_name',p_values->>'p_address',(p_values->>'p_latitude')::double precision,
 (p_values->>'p_longitude')::double precision,(p_values->>'p_capacity')::integer,p_values->>'p_location_zip',
 p_values->>'p_registration_mode',p_values->>'p_external_organizer',p_values->>'p_external_organization',
 p_values->>'p_external_website',p_values->>'p_external_contact',coalesce((p_values->>'p_permission_confirmed')::boolean,false));
 insert into public.event_series(organizer_id,rule,local_start,local_end,timezone) values(auth.uid(),p_rule,first_start,first_end,zone) returning id into series;
 update public.events set series_id=series,scheduled_local=first_start,recurrence_summary=summary where id=event_id;
 update public.event_series set template_id=event_id,template_data=(select to_jsonb(e) from public.events e where id=event_id) where id=series;
 perform public.extend_event_series(series);
 return event_id;
end;$$;
revoke all on function public.save_recurring_event(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.save_recurring_event(jsonb,jsonb) to authenticated;

-- Private series management reuses existing approval-aware writes.
create function public.manage_event_series(p_event_id uuid,p_scope text,p_cancel boolean,p_values jsonb default null,p_rule jsonb default null)
 returns void language plpgsql security definer set search_path='' as $$
declare chosen public.events; item public.events; s public.event_series; delta interval; duration interval; replacement uuid; replacement_series uuid;
begin
 select * into chosen from public.events where id=p_event_id;
 if not found or chosen.series_id is null then raise exception 'Recurring occurrence required.';end if;
 select * into s from public.event_series where id=chosen.series_id for update;
 if not found or not(communityhub_private.is_admin() or (communityhub_private.is_organizer() and s.organizer_id=auth.uid() and chosen.organizer_id=auth.uid())) then raise exception 'Series access denied.';end if;
 if p_scope is null or p_scope not in ('one','following','all') then raise exception 'Choose an edit scope.';end if;
 if p_cancel is null then raise exception 'Choose an action.';end if;
 if not p_cancel and chosen.starts_at<=now() then raise exception 'Choose an upcoming occurrence to edit the series.';end if;
 if p_rule is not null then
  if p_cancel or p_scope='one' then raise exception 'Schedule changes require following occurrences or entire series.';end if;
  replacement:=public.save_recurring_event(p_values,p_rule);
  select series_id into replacement_series from public.events where id=replacement;
  update public.event_series set organizer_id=s.organizer_id,continues_series=s.id where id=replacement_series;
  update public.events set organizer_id=s.organizer_id where series_id=replacement_series;
  update public.events set status='cancelled',updated_at=now() where series_id=s.id and ends_at>now()
    and (p_scope='all' or scheduled_local>=chosen.scheduled_local);
  update public.event_series set cancelled_from=case when p_scope='all' then local_start else chosen.scheduled_local end,
   status=case when p_scope='all' then 'cancelled' else status end where id=s.id;
  return;
 end if;
 if not p_cancel then
  if p_values is null then raise exception 'Event values required.';end if;
  delta:=((p_values->>'p_starts_at')::timestamptz at time zone s.timezone)-(chosen.starts_at at time zone s.timezone);
  duration:=((p_values->>'p_ends_at')::timestamptz at time zone s.timezone)-((p_values->>'p_starts_at')::timestamptz at time zone s.timezone);
 end if;
 for item in select * from public.events where series_id=s.id and ends_at>now()
  and (p_scope='all' or p_scope='one' and id=chosen.id or p_scope='following' and scheduled_local>=chosen.scheduled_local) order by scheduled_local for update loop
  if p_cancel then
   update public.events set status='cancelled',updated_at=now() where id=item.id;
  elsif item.starts_at>now() and item.status<>'cancelled' then
   perform public.save_event_with_location(item.id,p_values->>'p_title',p_values->>'p_description',p_values->>'p_category',
    communityhub_private.recurrence_instant((item.starts_at at time zone s.timezone)+delta,s.timezone),
    communityhub_private.recurrence_instant((item.starts_at at time zone s.timezone)+delta+duration,s.timezone),s.timezone,
    p_values->>'p_location_name',p_values->>'p_address',(p_values->>'p_latitude')::double precision,(p_values->>'p_longitude')::double precision,
    (p_values->>'p_capacity')::integer,p_values->>'p_location_zip',p_values->>'p_registration_mode',p_values->>'p_external_organizer',
    p_values->>'p_external_organization',p_values->>'p_external_website',p_values->>'p_external_contact',coalesce((p_values->>'p_permission_confirmed')::boolean,false));
  end if;
 end loop;
 if p_scope<>'one' then
  if p_cancel then
   update public.event_series set status=case when p_scope='all' then 'cancelled' else status end,
    cancelled_from=least(coalesce(cancelled_from,chosen.scheduled_local),chosen.scheduled_local) where id=s.id;
  else
   update public.event_series set status='pending',template_id=chosen.id,template_data=(select to_jsonb(e) from public.events e where id=chosen.id),time_shift=time_shift+delta,
    local_end=local_start+duration where id=s.id;
  end if;
 end if;
end;$$;
revoke all on function public.manage_event_series(uuid,text,boolean,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.manage_event_series(uuid,text,boolean,jsonb,jsonb) to authenticated;

create function public.review_event_series(p_event_id uuid,p_approve boolean,p_reason text) returns void
 language plpgsql security definer set search_path='' as $$
declare series uuid; item uuid;
begin
 if not communityhub_private.is_admin() then raise exception 'Administrator access required.';end if;
 select series_id into series from public.events where id=p_event_id;
 if series is null then raise exception 'Recurring occurrence required.';end if;
 perform 1 from public.event_series where id=series for update;
 for item in select id from public.events where series_id=series and status='pending' and ends_at>now() loop
  perform public.review_event(item,p_approve,p_reason);
 end loop;
 update public.event_series set status=case when p_approve then 'approved' else 'rejected' end where id=series and status<>'cancelled';
end;$$;
revoke all on function public.review_event_series(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.review_event_series(uuid,boolean,text) to authenticated;

-- One result per series, with filtering BEFORE selection. Public projection stays explicit.
create function public.discover_events(p_date text default 'any',p_query text default '') returns jsonb
 language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if p_date not in ('any','today','tomorrow','weekend','week','30days','month','nextmonth') then raise exception 'Invalid date filter.';end if;
 with matching as (
 select e.*, row_number() over(partition by coalesce(e.series_id,e.id) order by e.starts_at,e.id) as position
 from public.events e
 cross join lateral (select (now() at time zone e.timezone)::date as today) d
 cross join lateral (select case p_date
  when 'today' then d.today when 'tomorrow' then d.today+1
  when 'weekend' then d.today+case when extract(dow from d.today)=0 then -1 else (6-extract(dow from d.today)::integer+7)%7 end
  when 'month' then date_trunc('month',d.today)::date when 'nextmonth' then (date_trunc('month',d.today)+interval '1 month')::date else d.today end as first) f
 cross join lateral (select case p_date when 'tomorrow' then f.first+1 when 'today' then f.first+1
  when 'weekend' then f.first+2 when 'week' then f.first+7 when '30days' then f.first+30
  when 'month' then (date_trunc('month',d.today)+interval '1 month')::date
  when 'nextmonth' then (date_trunc('month',d.today)+interval '2 months')::date else null end as last) l
 where e.status='approved' and e.ends_at>now()
 and (p_date='any' or (e.starts_at at time zone e.timezone)::date<l.last and ((e.ends_at-interval '1 microsecond') at time zone e.timezone)::date>=f.first)
 and (coalesce(p_query,'')='' or concat_ws(' ',e.title,e.category,case when auth.uid() is not null then concat_ws(' ',e.description,e.address,e.location_name,e.external_organizer,e.external_organization,public.event_organizer_name(e.id)) end) ilike '%'||replace(replace(replace(left(p_query,200),'\','\\'),'%','\%'),'_','\_')||'%')
 )
 select coalesce(jsonb_agg(case when auth.uid() is null then jsonb_build_object(
 'id',id,'title',title,'category',category,'starts_at',starts_at,'ends_at',ends_at,'timezone',timezone,
 'latitude',round(latitude::numeric,1),'longitude',round(longitude::numeric,1),'series_id',series_id,'recurrence_summary',recurrence_summary)
 else to_jsonb(matching)-'position'||jsonb_build_object('organizer_name',coalesce(external_organizer,public.event_organizer_name(id))) end order by starts_at),'[]'::jsonb)
 into result from matching where position=1;
 return result;
end;$$;
revoke all on function public.discover_events(text,text) from public,anon,authenticated;
grant execute on function public.discover_events(text,text) to anon,authenticated;

create function public.event_series_dates(p_event_id uuid) returns table(id uuid,starts_at timestamptz,ends_at timestamptz,timezone text,recurrence_summary text)
 language sql stable security definer set search_path='' as $$
 select e.id,e.starts_at,e.ends_at,e.timezone,e.recurrence_summary from public.events e
 where auth.uid() is not null and e.series_id=(select series_id from public.events where events.id=p_event_id
  and (status='approved' or organizer_id=auth.uid() or communityhub_private.is_admin()))
 and (e.status='approved' or e.organizer_id=auth.uid() or communityhub_private.is_admin())
 and e.status<>'cancelled' and e.ends_at>now() order by e.starts_at limit 20;
$$;
revoke all on function public.event_series_dates(uuid) from public,anon,authenticated;
grant execute on function public.event_series_dates(uuid) to authenticated;
create or replace view public.event_list with (security_invoker=true) as
 select e.id,e.organizer_id,e.title,e.description,e.category,e.starts_at,e.ends_at,e.timezone,e.location_name,e.address,e.latitude,e.longitude,e.capacity,e.status,e.created_at,e.updated_at,
 coalesce(e.external_organizer,public.event_organizer_name(e.id)) as organizer_name,
 e.registration_mode,e.external_organizer,e.external_organization,e.external_website,e.external_contact,e.location_zip,e.series_id,e.scheduled_local,e.recurrence_summary
 from public.events e;
commit;
