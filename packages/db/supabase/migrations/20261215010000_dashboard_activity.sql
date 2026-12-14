-- The app remembers its last counted UTC day. Only totals reach this table.
-- A gap of 31 includes both longer absences and no previous report.
create table public.app_activity_counts (
  day date not null,
  platform text not null check (platform in ('ios', 'android')),
  gap integer not null check (gap between 1 and 31),
  signed_out bigint not null default 0,
  signed_in bigint not null default 0,
  primary key (day, platform, gap)
);
alter table public.app_activity_counts enable row level security;
revoke all on public.app_activity_counts from public, anon, authenticated;

-- Both apps use the public client even when signed in. A report can only
-- increment one counter today. Return the server's UTC day for the next check.
create function public.count_app_open(p_platform text, p_gap integer, p_signed_in boolean)
returns integer language sql security definer set search_path = '' as $$
  insert into public.app_activity_counts as a (day, platform, gap, signed_out, signed_in)
  values ((now() at time zone 'UTC')::date, p_platform, p_gap, (not p_signed_in)::int, p_signed_in::int)
  on conflict (day, platform, gap) do update set
    signed_out = a.signed_out + excluded.signed_out,
    signed_in = a.signed_in + excluded.signed_in
  returning day - date '1970-01-01';
$$;
revoke all on function public.count_app_open(text, integer, boolean) from public, anon, authenticated;
grant execute on function public.count_app_open(text, integer, boolean) to anon;

-- Each installation counts once per period: only its first report has its
-- previous day outside that period. Its sign-in status is the one on that report.
create function public.app_activity()
returns table (day date, days integer, platform text, signed_out bigint, signed_in bigint,
  returning_installs bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads app activity' using errcode = '42501';
  end if;
  return query
  with periods(ending, span) as (
    select today - i, 1 from generate_series(29, 0, -1) i
    union all values (today, 7), (today, 30)
  ), platforms as (
    select a.platform, min(a.day) as first_day from public.app_activity_counts a group by 1
  )
  select ending, span, p.platform, coalesce(sum(a.signed_out), 0)::bigint,
    coalesce(sum(a.signed_in), 0)::bigint,
    coalesce(sum(a.signed_out + a.signed_in) filter (where a.gap <= 30), 0)::bigint
  from periods cross join platforms p
  left join public.app_activity_counts a on a.platform = p.platform
    and a.day between ending - (span - 1) and ending
    and a.day - a.gap <= ending - span
  where ending >= p.first_day
  group by ending, span, p.platform order by span, ending, p.platform;
end;
$$;
revoke all on function public.app_activity() from public, anon, authenticated;
grant execute on function public.app_activity() to authenticated;

-- The existing indexes start with the owner. These reads span all accounts.
create index reading_history_app_last_idx on public.reading_history (last_at) where client in ('ios', 'android');
create index search_history_app_searched_idx on public.search_history (searched_at) where client in ('ios', 'android');

-- Account history can sync later. Count it on the original day without reading
-- the page or search words. AI messages have no platform and cannot be included.
create function public.app_history_activity()
returns table (days integer, active bigint, repeat_accounts bigint, readers bigint,
  visits bigint, listens bigint, searches bigint, ios_readers bigint, android_readers bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
  since timestamptz := (today - 29)::timestamp at time zone 'UTC';
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads app history totals' using errcode = '42501';
  end if;
  return query
  with events as (
    select r.user_id, r.last_at as moment, r.client as reading, r.listened
    from public.reading_history r where r.last_at between since and now() and r.client in ('ios', 'android')
    union all
    select s.user_id, s.searched_at, null, false
    from public.search_history s where s.searched_at between since and now() and s.client in ('ios', 'android')
  ), daily as (
    select user_id, (moment at time zone 'UTC')::date as day,
      count(reading) as reads, count(*) filter (where listened) as heard,
      count(*) filter (where reading is null) as runs,
      bool_or(reading = 'ios') as ios, bool_or(reading = 'android') as android
    from events group by 1, 2
  ), periods(n) as (values (1), (7), (30)), accounts as (
    select n, user_id, count(*) as active_days,
      sum(reads) as reads, sum(heard) as heard, sum(runs) as runs,
      bool_or(ios) as ios, bool_or(android) as android
    from periods join daily on day > today - n group by n, user_id
  )
  select n, count(user_id), count(*) filter (where active_days > 1),
    count(*) filter (where reads > 0), coalesce(sum(reads), 0)::bigint,
    coalesce(sum(heard), 0)::bigint, coalesce(sum(runs), 0)::bigint,
    count(*) filter (where ios), count(*) filter (where android)
  from periods left join accounts using (n) group by n order by n;
end;
$$;
revoke all on function public.app_history_activity() from public, anon, authenticated;
grant execute on function public.app_history_activity() to authenticated;
