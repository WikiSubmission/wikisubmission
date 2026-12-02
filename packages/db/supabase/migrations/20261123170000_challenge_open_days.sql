-- An admin reads the days still open (yesterday, today and tomorrow in UTC) as they are dealt now,
-- so the dashboard can show each day's rounds and deal a day or a place again. challenge_days
-- stays closed to every role but the service's; this reads it for an admin alone, and draws a
-- day not drawn yet, as its first read by a player would.

/** The open days, oldest first, each with its rounds as dealt now; null rounds when none can be. */
create function public.challenge_open_days() returns table (day date, round_ids uuid[])
language plpgsql security definer set search_path = '' as $$
declare
  d date;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin may read the open days' using errcode = '42501';
  end if;
  for d in select (now() at time zone 'utc')::date + i from generate_series(-1, 1) as i loop
    day := d;
    round_ids := public.challenge_draw(d);
    return next;
  end loop;
end $$;

revoke all on function public.challenge_open_days() from public, anon, authenticated;
grant execute on function public.challenge_open_days() to authenticated, service_role;
