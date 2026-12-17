-- One aggregate per platform, action and UTC day. The apps deduplicate locally.
create table public.app_action_counts (
  day date not null,
  platform text not null check (platform in ('ios', 'android')),
  activity text not null check (activity in ('reading', 'search', 'listening')),
  signed_out bigint not null default 0,
  signed_in bigint not null default 0,
  primary key (day, platform, activity)
);
alter table public.app_action_counts enable row level security;
revoke all on public.app_action_counts from public, anon, authenticated;

create function public.count_app_action(p_platform text, p_activity text, p_signed_in boolean)
returns integer language sql security definer set search_path = '' as $$
  insert into public.app_action_counts as a (day, platform, activity, signed_out, signed_in)
  values ((now() at time zone 'UTC')::date, p_platform, p_activity, (not p_signed_in)::int, p_signed_in::int)
  on conflict (day, platform, activity) do update set
    signed_out = a.signed_out + excluded.signed_out,
    signed_in = a.signed_in + excluded.signed_in
  returning day - date '1970-01-01';
$$;
revoke all on function public.count_app_action(text, text, boolean) from public, anon, authenticated;
grant execute on function public.count_app_action(text, text, boolean) to anon;

create function public.app_action_days()
returns table (day date, platform text, activity text, signed_out bigint, signed_in bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads app activity' using errcode = '42501';
  end if;
  return query
  with platforms as (
    select a.platform, min(a.day) as first_day from public.app_action_counts a group by a.platform
  )
  select today - i, p.platform, k.name, coalesce(a.signed_out, 0), coalesce(a.signed_in, 0)
  from platforms p cross join generate_series(89, 0, -1) i
  cross join (values ('reading'), ('search'), ('listening')) k(name)
  left join public.app_action_counts a on a.day = today - i and a.platform = p.platform and a.activity = k.name
  where today - i >= p.first_day
  order by 1, 2, 3;
end;
$$;
revoke all on function public.app_action_days() from public, anon, authenticated;
grant execute on function public.app_action_days() to authenticated;
