-- The ai service's daily ceilings count what a model call costs, in millionths of a dollar, not
-- its tokens (docs/Audits/2026-10-17-launch-audit.md, finding 32). A token of Opus output costs
-- two hundred times a cached token of Haiku input; counting both as one let a few deep answers
-- spend what thousands of overviews would. The service prices each call by its model: a reserve
-- at the input price for the request and the output price for its bound, settled from the usage
-- the provider reports (cache reads at a tenth of the input price, cache writes at one and a
-- quarter times it).
--
-- The limits keep their numbers: 20,000,000 is twenty dollars a day for answers, 8,000,000 eight
-- for overviews. Today's usage row, counted in tokens until now, reads as an underestimate for the
-- rest of the day.

alter table public.ai_limits rename column service_tokens to service_microdollars;
alter table public.ai_limits rename column service_overview_tokens to service_overview_microdollars;
alter table public.ai_limits rename constraint ai_limits_service_tokens_check to ai_limits_service_microdollars_check;
alter table public.ai_limits rename constraint ai_limits_service_overview_tokens_check to ai_limits_service_overview_microdollars_check;
comment on column public.ai_limits.service_microdollars is
  'Daily ceiling for answers, accounts and drawings, in millionths of a dollar at list price.';
comment on column public.ai_limits.service_overview_microdollars is
  'Daily ceiling for written search overviews, in millionths of a dollar at list price.';

alter table public.ai_service_usage rename column tokens to microdollars;
alter table public.ai_service_usage rename column overview_tokens to overview_microdollars;
alter table public.ai_service_usage rename constraint ai_service_usage_tokens_check to ai_service_usage_microdollars_check;
alter table public.ai_service_usage rename constraint ai_service_usage_overview_tokens_check to ai_service_usage_overview_microdollars_check;

alter table public.ai_token_reservations rename to ai_spend_reservations;
alter table public.ai_spend_reservations rename column tokens to microdollars;
alter table public.ai_spend_reservations rename constraint ai_token_reservations_pkey to ai_spend_reservations_pkey;
alter table public.ai_spend_reservations rename constraint ai_token_reservations_pool_check to ai_spend_reservations_pool_check;
alter table public.ai_spend_reservations rename constraint ai_token_reservations_tokens_check to ai_spend_reservations_microdollars_check;
alter table public.ai_spend_reservations rename constraint ai_token_reservations_day_fkey to ai_spend_reservations_day_fkey;
alter index public.ai_token_reservations_day rename to ai_spend_reservations_day;

drop function public.ai_limit_settings();
create function public.ai_limit_settings()
  returns table (
    guest_messages integer,
    member_messages integer,
    member_deeper integer,
    guest_per_minute integer,
    member_per_minute integer,
    service_answers integer,
    service_microdollars bigint,
    guest_overviews integer,
    service_searches integer,
    service_overview_microdollars bigint
  )
  language sql
  stable
  set search_path = ''
as $$
  select coalesce(l.guest_messages, 5), coalesce(l.member_messages, 30), coalesce(l.member_deeper, 5),
    coalesce(l.guest_per_minute, 2), coalesce(l.member_per_minute, 5),
    coalesce(l.service_answers, 3000), coalesce(l.service_microdollars, 20000000::bigint),
    coalesce(l.guest_overviews, 100), coalesce(l.service_searches, 30000),
    coalesce(l.service_overview_microdollars, 8000000::bigint)
  from (values(1)) v(n) left join public.ai_limits l on l.id = 'default';
$$;
revoke all on function public.ai_limit_settings() from public, anon;
grant execute on function public.ai_limit_settings() to authenticated, service_role;

create or replace function public.save_ai_limits(p_patch jsonb)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare l public.ai_limits; current_limits record;
begin
  if not public.has_role('developer') then raise exception 'only a developer changes AI limits' using errcode = '42501'; end if;
  if jsonb_typeof(p_patch) <> 'object' or exists (
    select 1 from jsonb_object_keys(p_patch) k where k not in ('guest_messages', 'member_messages',
      'member_deeper', 'guest_per_minute', 'member_per_minute', 'service_answers', 'service_microdollars',
      'guest_overviews', 'service_searches', 'service_overview_microdollars')) then
    raise exception 'invalid limit settings';
  end if;
  -- Serialize saves, including the first one, so separate edits never overwrite one another.
  perform pg_advisory_xact_lock(8273641);
  select * into current_limits from public.ai_limit_settings();
  select * into l from jsonb_populate_record(null::public.ai_limits,
    to_jsonb(current_limits) || p_patch || jsonb_build_object('id', 'default', 'updated_at', now()));
  insert into public.ai_limits select l.* on conflict(id) do update set
    guest_messages = excluded.guest_messages, member_messages = excluded.member_messages,
    member_deeper = excluded.member_deeper, guest_per_minute = excluded.guest_per_minute,
    member_per_minute = excluded.member_per_minute, service_answers = excluded.service_answers,
    service_microdollars = excluded.service_microdollars, guest_overviews = excluded.guest_overviews,
    service_searches = excluded.service_searches,
    service_overview_microdollars = excluded.service_overview_microdollars;
end;
$$;

-- Holds what a model call may cost, against the day's ceiling for its pool, until it settles.
drop function public.reserve_ai_tokens(uuid, bigint, text);
create function public.reserve_ai_spend(p_id uuid, p_microdollars bigint, p_pool text default 'answers')
  returns boolean
  language plpgsql
  set search_path = ''
as $$
declare d date := (clock_timestamp() at time zone 'UTC')::date; used bigint; spend_limit bigint;
begin
  if p_microdollars < 1 then raise exception 'invalid spend reservation'; end if;
  if p_pool not in ('answers', 'overviews') then raise exception 'invalid spend pool'; end if;
  insert into public.ai_service_usage(day) values(d) on conflict do nothing;
  select case when p_pool = 'overviews' then overview_microdollars else microdollars end
    into used from public.ai_service_usage where day = d for update;
  select case when p_pool = 'overviews' then service_overview_microdollars else service_microdollars end
    into spend_limit from public.ai_limit_settings();
  if used + p_microdollars > spend_limit then return false; end if;
  insert into public.ai_spend_reservations(id, day, microdollars, pool) values(p_id, d, p_microdollars, p_pool);
  if p_pool = 'overviews' then
    update public.ai_service_usage set overview_microdollars = overview_microdollars + p_microdollars where day = d;
  else
    update public.ai_service_usage set microdollars = microdollars + p_microdollars where day = d;
  end if;
  delete from public.ai_service_usage where day < d - 30;
  return true;
end;
$$;

-- Replaces a reservation with what the call cost; a reservation settles once.
drop function public.settle_ai_tokens(uuid, bigint);
create function public.settle_ai_spend(p_id uuid, p_microdollars bigint)
  returns void
  language plpgsql
  set search_path = ''
as $$
declare r public.ai_spend_reservations;
begin
  select * into r from public.ai_spend_reservations where id = p_id for update;
  if not found or r.settled or p_microdollars < 0 then return; end if;
  if r.pool = 'overviews' then
    update public.ai_service_usage
      set overview_microdollars = greatest(0, overview_microdollars + p_microdollars - r.microdollars)
      where day = r.day;
  else
    update public.ai_service_usage
      set microdollars = greatest(0, microdollars + p_microdollars - r.microdollars)
      where day = r.day;
  end if;
  update public.ai_spend_reservations set settled = true where id = p_id;
end;
$$;

revoke all on function public.reserve_ai_spend(uuid, bigint, text), public.settle_ai_spend(uuid, bigint)
  from public, anon, authenticated;
grant execute on function public.reserve_ai_spend(uuid, bigint, text), public.settle_ai_spend(uuid, bigint)
  to service_role;
