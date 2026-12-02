-- An overview that fails before any model is asked gave the service its allowance back and kept
-- the address's, so a reader could spend a day's overviews on a database hiccup. This gives the
-- address's back, as return_ai_service_allowance does the service's: one of today's, never below
-- zero, and nothing of a day that has turned.
create function public.return_ai_overview(p_subject text) returns void
  language sql
  set search_path = ''
as $$
  update public.ai_overview_usage set overviews = greatest(0, overviews - 1)
  where subject = p_subject and day = (clock_timestamp() at time zone 'UTC')::date
$$;

revoke all on function public.return_ai_overview(text) from public, anon, authenticated;
grant execute on function public.return_ai_overview(text) to service_role;
