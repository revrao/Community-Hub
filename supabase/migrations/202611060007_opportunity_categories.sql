begin;
set local lock_timeout='5s';
-- Existing category values remain valid. This is atomic and does not rewrite event data.
alter table public.events drop constraint events_category_check;
alter table public.events add constraint events_category_check check(category in (
 'volunteering','community_event','networking','education','sports','arts','wellness'
)) not valid;
alter table public.events validate constraint events_category_check;
-- save_event uses this table constraint, so all existing RPC authorization and validation stay intact.
commit;
