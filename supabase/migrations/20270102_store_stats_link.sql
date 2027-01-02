-- Link stores to the store_stats view so the API can embed it.
--
-- The app loads stores with `select('*, store_stats(*)')` (marketplace,
-- storefront, seller's own store). store_stats is a view, and the Supabase
-- API (PostgREST) stopped finding a relationship between stores and it:
--   PGRST200 "Could not find a relationship between 'stores' and 'store_stats'"
--
-- A function named after the view that takes a stores row is a PostgREST
-- "computed relationship". `rows 1` makes it to-one, so store_stats comes back
-- as an object, which is what the frontend expects. It runs as the caller
-- (security invoker), so the view's own visibility rule still applies: a store
-- is visible to its owner, or to everyone once it is active and verified.

create or replace function public.store_stats(public.stores)
returns setof public.store_stats
language sql stable
rows 1
set search_path to 'public'
as $$
  select * from public.store_stats where store_id = $1.id;
$$;

grant execute on function public.store_stats(public.stores) to anon, authenticated, service_role;

-- Make the API pick up the new relationship straight away.
notify pgrst, 'reload schema';
