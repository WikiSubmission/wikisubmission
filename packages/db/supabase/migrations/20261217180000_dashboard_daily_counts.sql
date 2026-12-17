-- Count admissions alongside the service total. Earlier answers have no known sign-in
-- status. Saved transcripts cannot reconstruct it after a deletion or a chat import.
alter table public.ai_service_usage
  add column guest_answers integer not null default 0 check (guest_answers >= 0),
  add column member_answers integer not null default 0 check (member_answers >= 0);

create or replace function public.reserve_ai_chat(
  p_subject text,
  p_user uuid default null,
  p_deep boolean default false,
  p_request uuid default gen_random_uuid()
) returns jsonb
  language plpgsql
  set search_path = ''
as $$
declare
  t timestamptz := clock_timestamp();
  d date := (t at time zone 'UTC')::date;
  reset_at timestamptz := ((d + 1)::timestamp at time zone 'UTC');
  a record;
  u public.ai_chat_usage;
  reason text;
  wait_seconds integer;
  answered integer;
  answer_limit integer;
begin
  select * into a from public.ai_chat_allowance(p_user);
  insert into public.ai_chat_usage(subject, user_id, day, burst_tokens, burst_at)
    values(p_subject, p_user, d, a.per_minute, t) on conflict(subject) do nothing;
  select * into u from public.ai_chat_usage where subject = p_subject for update;
  if u.user_id is distinct from p_user then raise exception 'caller does not match'; end if;
  if u.active_until > t then
    reason := 'busy';
    wait_seconds := least(2, greatest(1, ceil(extract(epoch from u.active_until - t))::integer));
  else
    if u.day <> d then u.messages := 0; u.deeper := 0; end if;
    u.burst_tokens := least(a.per_minute, u.burst_tokens + greatest(0, extract(epoch from t - u.burst_at)) * a.per_minute / 60);
    if u.messages >= a.messages then
      reason := case when p_user is null then 'guest_daily' else 'member_daily' end;
    elsif p_deep and u.deeper >= a.deeper then reason := 'deep_daily';
    elsif u.burst_tokens < 1 then
      reason := 'burst';
      wait_seconds := greatest(1, ceil((1 - u.burst_tokens) * 60 / a.per_minute)::integer);
    end if;
  end if;
  if reason is null then
    insert into public.ai_service_usage(day) values(d) on conflict do nothing;
    select answers into answered from public.ai_service_usage where day = d for update;
    select service_answers into answer_limit from public.ai_limit_settings();
    if answered >= answer_limit then
      reason := 'service_daily';
    else
      update public.ai_service_usage set answers = answers + 1,
        guest_answers = guest_answers + (p_user is null)::integer,
        member_answers = member_answers + (p_user is not null)::integer
      where day = d;
    end if;
  end if;
  if reason is not null then
    return jsonb_build_object('allowed', false, 'reason', reason,
      'retryAfter', coalesce(wait_seconds, ceil(extract(epoch from reset_at - t))::integer),
      'resetsAt', case when reason in ('guest_daily', 'member_daily', 'deep_daily', 'service_daily')
        then reset_at else null end);
  end if;
  update public.ai_chat_usage set day = d, messages = u.messages + 1,
    deeper = u.deeper + case when p_deep then 1 else 0 end,
    burst_tokens = u.burst_tokens - 1, burst_at = t,
    active_request = p_request, active_deep = p_deep,
    active_until = t + case when p_deep then interval '300 seconds' else interval '150 seconds' end
    where subject = p_subject;
  -- Guests leave no address behind, and idle guest rows are kept for one week.
  delete from public.ai_chat_usage where user_id is null and day < d - 7;
  return jsonb_build_object('allowed', true);
end;
$$;

create or replace function public.finish_ai_chat(p_subject text, p_request uuid, p_refund boolean)
  returns void
  language plpgsql
  set search_path = ''
as $$
declare
  admitted date;
  guest boolean;
begin
  update public.ai_chat_usage set
    messages = messages - case when p_refund then 1 else 0 end,
    deeper = deeper - case when p_refund and active_deep then 1 else 0 end,
    active_request = null, active_until = null, active_deep = false
  where subject = p_subject and active_request = p_request
  returning day, user_id is null into admitted, guest;
  -- A replayed refund must not take another request's answer, even across midnight.
  if found and p_refund then
    update public.ai_service_usage set answers = greatest(0, answers - 1),
      guest_answers = greatest(0, guest_answers - guest::integer),
      member_answers = greatest(0, member_answers - (not guest)::integer)
    where day = admitted;
  end if;
end;
$$;

-- PostgreSQL requires recreating a table function when appending output columns.
drop function public.ai_usage_days(integer);
create or replace function public.ai_usage_days(p_days integer default 30)
  returns table (day date, answers integer, overviews integer, searches integer,
    microdollars bigint, accounts integer, messages integer,
    guest_answers integer, member_answers integer)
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
    where m.role = 'user' and not m.imported and c.user_id is not null
      and m.created_at >= (first_day::timestamp at time zone 'UTC')
    group by 1
  )
  select days.d, coalesce(s.answers, 0), coalesce(s.overviews, 0), coalesce(s.searches, 0),
    coalesce(s.microdollars + s.overview_microdollars, 0)::bigint, coalesce(a.accounts, 0),
    coalesce(a.messages, 0), coalesce(s.guest_answers, 0), coalesce(s.member_answers, 0)
  from days
  left join public.ai_service_usage s on s.day = days.d
  left join asked a on a.d = days.d
  order by days.d;
end;
$$;

revoke all on function public.ai_usage_days(integer) from public, anon, authenticated;
grant execute on function public.ai_usage_days(integer) to authenticated, service_role;

-- Return one count per UTC day instead of transferring every profile to the dashboard.
create function public.member_join_days()
returns table (day date, joined bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads account totals' using errcode = '42501';
  end if;
  return query
    with counts as (
      select (p.created_at at time zone 'UTC')::date as d, count(*) as n
      from public.profiles p group by 1
    ), bounds as (
      select (now() at time zone 'UTC')::date as today
    )
    select today - i, coalesce(n, 0)
    from bounds cross join lateral generate_series(0, greatest(29, today - (select min(d) from counts))) i
    left join counts on d = today - i
    order by 1;
end;
$$;
revoke all on function public.member_join_days() from public, anon, authenticated;
grant execute on function public.member_join_days() to authenticated;
