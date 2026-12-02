begin;
-- Keep user_roles (one row/user) authoritative. No existing accounts or events change.
-- Private directory: emails never enter public profiles/views or general member search.
create function public.admin_organizer_members(p_search text default '', p_organizers_only boolean default true, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not communityhub_private.is_admin() then raise exception 'Administrator access required.'; end if;
 if p_offset is null or p_offset<0 or p_organizers_only is null or length(coalesce(p_search,''))>100 then raise exception 'Invalid directory query.'; end if;
 p_search:=lower(btrim(coalesce(p_search,'')));
 with matches as (
  select p.id as user_id,p.display_name,u.email,
   case when r.role='admin' then 'admin' when r.role='organizer' then 'organizer'
    when q.status='pending' then 'pending' else 'user' end as status,
   case when r.role='organizer' then r.assigned_at else null end as approved_at
  from public.profiles p join auth.users u on u.id=p.id
  left join public.user_roles r on r.user_id=p.id
  left join public.organizer_requests q on q.user_id=p.id
  where (not p_organizers_only or r.role='organizer') and
   (p_search='' or strpos(lower(p.display_name),p_search)>0 or strpos(lower(coalesce(u.email,'')),p_search)>0)
 ), page as (select * from matches order by lower(display_name),user_id limit 50 offset p_offset)
 select jsonb_build_object(
  'members',coalesce((select jsonb_agg(to_jsonb(page) order by lower(display_name),user_id) from page),'[]'::jsonb),
  'total_matches',(select count(*) from matches),
  'organizer_count',(select count(*) from public.user_roles where role='organizer'),
  'pending_count',(select count(*) from public.organizer_requests q where q.status='pending'
   and not exists(select 1 from public.user_roles r where r.user_id=q.user_id))
 ) into result;
 return result;
end; $$;

create function public.set_organizer(p_user_id uuid,p_grant boolean) returns void
language plpgsql security definer set search_path='' as $$
declare old_role text;
begin
 -- Same lock/order as set_administrator; serialize both interfaces and recheck authority.
 lock table public.user_roles in share row exclusive mode;
 if not communityhub_private.is_admin() then raise exception 'Administrator access required.'; end if;
 if p_user_id is null or p_grant is null then raise exception 'Choose a member and action.'; end if;
 perform 1 from public.profiles where id=p_user_id;
 if not found then raise exception 'Member not found.'; end if;
 select role into old_role from public.user_roles where user_id=p_user_id;
 if old_role='admin' then raise exception 'Administrator accounts cannot be changed through organizer management.'; end if;
 if p_grant then
  if old_role is distinct from 'organizer' then
   insert into public.user_roles(user_id,role,assigned_by) values(p_user_id,'organizer',auth.uid());
  end if;
  -- A direct grant needs no application; synchronize one if it already exists.
  update public.organizer_requests set status='approved',reviewed_by=auth.uid(),reviewed_at=now() where user_id=p_user_id and status<>'approved';
  if old_role='organizer' then return; end if;
 else
  if old_role is distinct from 'organizer' then return; end if;
  delete from public.user_roles where user_id=p_user_id and role='organizer';
  -- Rejected is the existing reapplication state. Audit retains previous approvals.
  update public.organizer_requests set status='rejected',reviewed_by=auth.uid(),reviewed_at=now() where user_id=p_user_id;
 end if;
 insert into public.moderation_actions(actor_id,target_id,action,reason)
 values(auth.uid(),p_user_id,case when p_grant then 'organizer_granted' else 'organizer_revoked' end,
  case when p_grant then 'Organizer access granted through Manage Organizers' else 'Organizer access revoked; events and participation history retained' end);
end; $$;

-- Preserve existing request RPC contracts, but use the same role lock/authorization path.
create or replace function public.request_organizer() returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Please sign in.'; end if;
 lock table public.user_roles in share row exclusive mode;
 if communityhub_private.is_organizer() then raise exception 'You already have organizer access.'; end if;
 insert into public.organizer_requests(user_id) values(auth.uid()) on conflict(user_id)
 do update set status='pending',created_at=now(),reviewed_by=null,reviewed_at=null where organizer_requests.status='rejected';
end; $$;
create or replace function public.review_organizer(p_user_id uuid,p_approve boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 lock table public.user_roles in share row exclusive mode;
 if not communityhub_private.is_admin() then raise exception 'Administrator access required.'; end if;
 if p_user_id is null or p_approve is null then raise exception 'Choose a member and action.'; end if;
 if exists(select 1 from public.user_roles where user_id=p_user_id and role='admin') then
  raise exception 'Administrator accounts cannot be changed through organizer management.';
 end if;
 perform 1 from public.organizer_requests where user_id=p_user_id and status='pending' for update;
 if not found then raise exception 'No pending request found. Refresh the organizer requests.'; end if;
 if p_approve then perform public.set_organizer(p_user_id,true);
 else update public.organizer_requests set status='rejected',reviewed_by=auth.uid(),reviewed_at=now() where user_id=p_user_id;
 end if;
 insert into public.moderation_actions(actor_id,target_id,action,reason)
 values(auth.uid(),p_user_id,'organizer_review',case when p_approve then 'Approved' else 'Rejected' end);
end; $$;
revoke all on function public.admin_organizer_members(text,boolean,integer),public.set_organizer(uuid,boolean),public.request_organizer(),public.review_organizer(uuid,boolean) from public,anon,authenticated;
grant execute on function public.admin_organizer_members(text,boolean,integer),public.set_organizer(uuid,boolean),public.request_organizer(),public.review_organizer(uuid,boolean) to authenticated;
commit;
