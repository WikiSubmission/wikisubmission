-- What the dashboard reads of how SubmissionAI and an account are used: counts and moments only,
-- never a message, a search or a page read. Each is a developer's, as member_ai_usage is.

-- An account's messages by when they were asked, for the counts below.
create index ai_messages_asked_idx on public.ai_messages (created_at)
  where role = 'user' and not imported;

-- SubmissionAI's use a day, oldest first, for its trend: the service's own counts (every answer,
-- overview and search, a guest's included) and what it spent, beside how many accounts asked that day and how many
-- messages they sent, from their saved conversations. A day with nothing reads as zeros.
create function public.ai_usage_days(p_days integer default 30)
  returns table (day date, answers integer, overviews integer, searches integer,
    microdollars bigint, accounts integer, messages integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  last_day date := (now() at time zone 'UTC')::date;
  first_day date := last_day - (least(greatest(coalesce(p_days, 30), 1), 365) - 1);
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads AI usage' using errcode = '42501';
  end if;
  return query
  with days as (
    select g::date as d from generate_series(first_day, last_day, interval '1 day') g
  ), asked as (
    select (m.created_at at time zone 'UTC')::date as d,
      count(distinct c.user_id)::integer as accounts, count(*)::integer as messages
    from public.ai_messages m
    join public.ai_conversations c on c.id = m.conversation_id
    where m.role = 'user' and not m.imported
      and m.created_at >= (first_day::timestamp at time zone 'UTC')
    group by 1
  )
  select days.d, coalesce(s.answers, 0), coalesce(s.overviews, 0), coalesce(s.searches, 0),
    coalesce(s.microdollars + s.overview_microdollars, 0)::bigint, coalesce(a.accounts, 0),
    coalesce(a.messages, 0)
  from days
  left join public.ai_service_usage s on s.day = days.d
  left join asked a on a.d = days.d
  order by days.d;
end;
$$;

-- The accounts that asked SubmissionAI most in the last p_days days, most first: their messages,
-- the conversations they were in, the days they asked on and when they last did.
create function public.ai_usage_accounts(p_days integer default 30, p_limit integer default 25)
  returns table (user_id uuid, name text, email text, role text, messages integer,
    conversations integer, days integer, last_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365));
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads AI usage' using errcode = '42501';
  end if;
  return query
  select c.user_id, p.display_name, p.email, p.role::text,
    count(*)::integer, count(distinct c.id)::integer,
    count(distinct (m.created_at at time zone 'UTC')::date)::integer, max(m.created_at)
  from public.ai_messages m
  join public.ai_conversations c on c.id = m.conversation_id
  join public.profiles p on p.id = c.user_id
  where m.role = 'user' and not m.imported and m.created_at >= since
  group by c.user_id, p.display_name, p.email, p.role
  order by count(*) desc, max(m.created_at) desc
  limit least(greatest(coalesce(p_limit, 25), 1), 200);
end;
$$;

-- One account at a glance, for its sheet: when it joined and last signed in, when it was last
-- seen anywhere (a sign in, a device, a page read, a search, a question), its devices, and in the
-- last 30 days its questions to SubmissionAI, its reading and its searches.
create function public.member_snapshot(p_member uuid)
  returns table (joined_at timestamptz, signed_in_at timestamptz, seen_at timestamptz,
    devices integer, devices_on integer, device_seen_at timestamptz,
    ai_messages integer, ai_conversations integer, ai_last_at timestamptz,
    visits integer, read_seconds integer, read_last_at timestamptz,
    searches integer, searched_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  since timestamptz := now() - interval '30 days';
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads a member''s activity' using errcode = '42501';
  end if;
  return query
  with account as (
    select p.created_at as joined_at, u.last_sign_in_at as signed_in_at
    from public.profiles p left join auth.users u on u.id = p.id
    where p.id = p_member
  ), device as (
    select count(*)::integer as devices,
      (count(*) filter (where d.enabled and d.disabled_at is null))::integer as devices_on,
      max(d.seen_at) as device_seen_at
    from public.notification_devices d where d.user_id = p_member
  ), ai as (
    select (count(*) filter (where m.created_at >= since))::integer as ai_messages,
      (count(distinct c.id) filter (where m.created_at >= since))::integer as ai_conversations,
      max(m.created_at) as ai_last_at
    from public.ai_conversations c
    join public.ai_messages m on m.conversation_id = c.id and m.role = 'user' and not m.imported
    where c.user_id = p_member
  ), reading as (
    select (count(*) filter (where r.last_at >= since))::integer as visits,
      coalesce(sum(r.seconds) filter (where r.last_at >= since), 0)::integer as read_seconds,
      max(r.last_at) as read_last_at
    from public.reading_history r where r.user_id = p_member
  ), searching as (
    select (count(*) filter (where s.searched_at >= since))::integer as searches,
      max(s.searched_at) as searched_at
    from public.search_history s where s.user_id = p_member
  )
  select account.joined_at, account.signed_in_at,
    greatest(account.signed_in_at, device.device_seen_at, ai.ai_last_at, reading.read_last_at,
      searching.searched_at),
    device.devices, device.devices_on, device.device_seen_at,
    ai.ai_messages, ai.ai_conversations, ai.ai_last_at,
    reading.visits, reading.read_seconds, reading.read_last_at,
    searching.searches, searching.searched_at
  from account, device, ai, reading, searching;
end;
$$;

revoke all on function public.ai_usage_days(integer) from public, anon, authenticated;
revoke all on function public.ai_usage_accounts(integer, integer) from public, anon, authenticated;
revoke all on function public.member_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.ai_usage_days(integer) to authenticated, service_role;
grant execute on function public.ai_usage_accounts(integer, integer) to authenticated, service_role;
grant execute on function public.member_snapshot(uuid) to authenticated, service_role;
