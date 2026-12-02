-- Challenge rounds go live as written, a day can be dealt again, and the boards name only those
-- who ask to be named.
--
-- No approval: a round written is a round drawn. An admin who finds one wrong removes it
-- (`removed_at`), which keeps it for the tries and history that hold it and draws it no more; a
-- day still open that holds it is dealt a fresh round in its place. An admin can also deal an
-- open day again whole. Either way a try already begun keeps the rounds it was dealt
-- (`challenge_attempts.round_ids`), so its moves are always judged against the rounds they were
-- made in; the new deal reaches only those who have not begun.
--
-- The boards show a player's display name only when they have chosen to be named
-- (`challenges.named`, a setting they turn on from a board or their profile); everyone else is
-- Anonymous, the viewer's own row marked as theirs either way.

-- A round removed stays for what holds it. No round was retired when this ran, so every round
-- is live; a migration writes no content (scripts/check-migrations.mjs).
alter table public.challenge_rounds add column removed_at timestamptz;
drop index public.challenge_rounds_approved;
alter table public.challenge_rounds drop column state;
create index challenge_rounds_live on public.challenge_rounds (kind) where removed_at is null;
comment on column public.challenge_rounds.removed_at is 'When an admin removed the round: it is drawn no more, and the tries and history that hold it keep it.';
comment on table public.challenge_rounds is 'The rounds of the daily challenges, each one of six games: its content and answer (body), why, and the verses or passages that show it. Content, logged in content_changes; written ahead and drawn as written, removed by an admin when wrong, read through the challenge functions, which never hand out an answer before the round is over.';

-- A try keeps the rounds it was dealt.
alter table public.challenge_attempts add column round_ids uuid[];
update public.challenge_attempts a set round_ids = d.round_ids from public.challenge_days d where d.day = a.day;
delete from public.challenge_attempts where round_ids is null;
alter table public.challenge_attempts alter column round_ids set not null,
  add constraint challenge_attempts_round_ids_check check (cardinality(round_ids) between 1 and 10);
comment on column public.challenge_attempts.round_ids is 'The rounds the try was dealt when it began, kept though the day is dealt again.';

/** The games a day's place takes, the one the day favors first: its first, its second. */
create function public.challenge_place_kinds(p_day date, p_place integer) returns text[]
language sql immutable set search_path = '' as $$
  select case p_place
    when 1 then array['word', 'word']
    when 2 then case when (p_day - date '2026-01-01') % 2 = 0 then array['fact', 'said'] else array['said', 'fact'] end
    when 3 then array['order', 'order']
    when 4 then array['whoami', 'whoami']
    else array['groups', 'groups'] end;
$$;

/**
 * A live round for a day's place, none of `p_avoid`: rounds no day has used first, the place's
 * favored game before its other, then an order `p_seed` decides. Null when there is none.
 */
create function public.challenge_pick(p_day date, p_place integer, p_avoid uuid[], p_seed text) returns uuid
language sql stable security definer set search_path = '' as $$
  select q.id
  from public.challenge_rounds q,
    lateral (select public.challenge_place_kinds(p_day, p_place) as kinds) k
  where q.removed_at is null and q.kind = any (k.kinds) and not (q.id = any (coalesce(p_avoid, '{}')))
  order by exists (select 1 from public.challenge_days cd where q.id = any (cd.round_ids)),
    q.kind <> k.kinds[1], md5(p_seed || q.id::text)
  limit 1;
$$;

/**
 * A day's rounds, drawn and kept on the first read of an open day: a missing word; a fact or a
 * line to place, taking turns by the day; a passage to order; who am I; and three groups. Null
 * when the day is not open and was never drawn, or a place has no live round.
 */
create or replace function public.challenge_draw(p_day date) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  picked uuid[];
  one uuid;
begin
  select round_ids into picked from public.challenge_days where day = p_day;
  if picked is not null or not public.challenge_day_open(p_day) then return picked; end if;
  picked := '{}';
  for i in 1 .. 5 loop
    one := public.challenge_pick(p_day, i, picked, p_day::text);
    if one is null then return null; end if;
    picked := picked || one;
  end loop;
  insert into public.challenge_days (day, round_ids) values (p_day, picked) on conflict (day) do nothing;
  select round_ids into picked from public.challenge_days where day = p_day;
  return picked;
end $$;

/** Whether a round's answers are not out yet: a day still open holds it, or a try at one. */
create or replace function public.challenge_round_open(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.challenge_days cd
      where p_id = any (cd.round_ids) and public.challenge_day_open(cd.day))
    or exists (
      select 1 from public.challenge_attempts a
      where p_id = any (a.round_ids) and public.challenge_day_open(a.day));
$$;

/**
 * A day's challenge for anyone, as challenge_sheet shows it: a signed-in player's own try once
 * begun, with the rounds it was dealt, else the day's rounds and no try. Today in UTC when no day
 * is given. Null when there is no set that day.
 */
create or replace function public.challenge_set(p_day date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d date := coalesce(p_day, (now() at time zone 'utc')::date);
  ids uuid[] := public.challenge_draw(d);
  mine public.challenge_attempts;
begin
  if ids is null then return null; end if;
  if auth.uid() is not null then
    select * into mine from public.challenge_attempts where user_id = auth.uid() and day = d;
  end if;
  return public.challenge_sheet(d, coalesce(mine.round_ids, ids), mine);
end $$;

/**
 * Begins a try at an open day, or resumes one: a signed-in player's own; else the guest's try
 * named by `p_attempt`, which a player now signed in takes as theirs when they have none that
 * day; else a new one, dealt the day's rounds as they stand. Answers the day as challenge_sheet
 * shows it, with the try's own rounds.
 */
create or replace function public.challenge_start(p_day date, p_attempt uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[] := public.challenge_draw(p_day);
  attempt public.challenge_attempts;
begin
  if ids is null or not public.challenge_day_open(p_day) then
    raise exception 'no challenge to play that day' using errcode = '22023';
  end if;
  -- A guest's try a week old was never claimed; it goes.
  delete from public.challenge_attempts where user_id is null and created_at < now() - interval '7 days';
  if auth.uid() is not null then
    select * into attempt from public.challenge_attempts where user_id = auth.uid() and day = p_day;
    if attempt.id is null and p_attempt is not null then
      update public.challenge_attempts set user_id = auth.uid()
        where id = p_attempt and day = p_day and user_id is null
        returning * into attempt;
    end if;
    if attempt.id is null then
      insert into public.challenge_attempts (day, user_id, round_ids) values (p_day, auth.uid(), ids)
        on conflict (user_id, day) do nothing
        returning * into attempt;
      if attempt.id is null then
        select * into attempt from public.challenge_attempts where user_id = auth.uid() and day = p_day;
      end if;
    end if;
  else
    if p_attempt is not null then
      select * into attempt from public.challenge_attempts
        where id = p_attempt and day = p_day and user_id is null;
    end if;
    if attempt.id is null then
      insert into public.challenge_attempts (day, round_ids) values (p_day, ids) returning * into attempt;
    end if;
  end if;
  return public.challenge_sheet(p_day, attempt.round_ids, attempt);
end $$;

/**
 * Makes a move in a try's round being played, and judges it at once, against the rounds the try
 * was dealt. As before otherwise: a move stands; a round over keeps its points and the next is
 * played; the last finishes the try, timed from its start; a finished try answers its result.
 */
create or replace function public.challenge_move(p_attempt uuid, p_move jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  attempt public.challenge_attempts;
  ids uuid[];
  n integer;
  r public.challenge_rounds;
  played jsonb;
  view jsonb;
  over boolean;
begin
  if p_move is null or jsonb_typeof(p_move) <> 'object' then
    raise exception 'not a move this round takes' using errcode = '22023';
  end if;
  select * into attempt from public.challenge_attempts where id = p_attempt for update;
  if attempt.id is null or (attempt.user_id is not null and attempt.user_id is distinct from auth.uid()) then
    raise exception 'no such try' using errcode = '22023';
  end if;
  ids := attempt.round_ids;
  if attempt.finished_at is not null then
    return jsonb_build_object('done', true, 'result', public.challenge_result(attempt, cardinality(ids)));
  end if;
  n := cardinality(attempt.points);
  select * into r from public.challenge_rounds where id = ids[n + 1];
  played := coalesce(attempt.moves->n, '[]'::jsonb) || jsonb_build_array(p_move);
  view := public.challenge_view(r, played);
  over := (view->>'done')::boolean;
  update public.challenge_attempts set
      moves = case when jsonb_array_length(moves) > n then jsonb_set(moves, array[n::text], played)
        else moves || jsonb_build_array(played) end,
      points = case when over then points || (view->>'points')::smallint else points end,
      score = score + case when over then (view->>'points')::smallint else 0 end,
      finished_at = case when over and n + 1 = cardinality(ids) then now() end,
      ms = case when over and n + 1 = cardinality(ids)
        then least((extract(epoch from now() - created_at) * 1000)::integer, 86400000) else 0 end
    where id = p_attempt
    returning * into attempt;
  if over then perform public.challenge_record(r.id, (view->>'points')::integer); end if;
  return jsonb_build_object('index', n, 'round', view, 'done', attempt.finished_at is not null,
    'result', public.challenge_result(attempt, cardinality(ids)));
end $$;

/**
 * Judges a round whose answers are out (no day or try still open holds it), after `p_moves`:
 * practice, and a day that is over, whose rounds may since have been removed. Nothing is kept but
 * a signed-in player's history, recorded when the moves end the round.
 */
create or replace function public.challenge_try(p_round uuid, p_moves jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.challenge_rounds;
  view jsonb;
begin
  select * into r from public.challenge_rounds where id = p_round;
  if r.id is null or public.challenge_round_open(p_round) then
    raise exception 'a round that is not out yet' using errcode = '22023';
  end if;
  view := public.challenge_view(r, p_moves);
  -- The same moves sent again record nothing more.
  if (view->>'done')::boolean and not exists (select 1 from public.challenge_history
      where user_id = auth.uid() and round_id = r.id and last_at > now() - interval '1 minute') then
    perform public.challenge_record(r.id, (view->>'points')::integer);
  end if;
  return view;
end $$;

/**
 * A guest's finished try, claimed by the player now signed in, as before. Their day as
 * challenge_sheet shows it, with the try's own rounds, or null while they have no try finished.
 */
create or replace function public.challenge_claim(p_claim uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  attempt public.challenge_attempts;
begin
  if auth.uid() is null then raise exception 'sign in to claim a try' using errcode = '42501'; end if;
  select * into attempt from public.challenge_attempts where id = p_claim;
  if attempt.id is null then return null; end if;
  if attempt.user_id is null and attempt.finished_at is not null and public.challenge_day_open(attempt.day)
    and attempt.created_at > now() - interval '7 days'
    and not exists (select 1 from public.challenge_attempts
      where user_id = auth.uid() and day = attempt.day) then
    update public.challenge_attempts set user_id = auth.uid() where id = p_claim and user_id is null;
  end if;
  select * into attempt from public.challenge_attempts
    where user_id = auth.uid() and day = attempt.day and finished_at is not null;
  if attempt.id is null then return null; end if;
  return public.challenge_sheet(attempt.day, attempt.round_ids, attempt);
end $$;

/** Whether a player has chosen to be named on the challenge boards. */
create function public.challenge_named(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from public.preferences
    where user_id = p_user and key = 'challenges.named'), false);
$$;

/**
 * A board: 'day', the day's players by score, then time; 'week', the seven days to `p_day` by the
 * sum of both; 'streak', the days in a row each player has played to `p_day` or the day before.
 * The best fifty, then the viewer's own place when it is further down. A player is named by their
 * display name only when they have chosen to be (`challenges.named`), else Anonymous.
 */
create or replace function public.challenge_board(p_board text, p_day date default null)
returns table (place integer, name text, score integer, ms bigint, viewer boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  d date := coalesce(p_day, (now() at time zone 'utc')::date);
begin
  if p_board not in ('day', 'week', 'streak') then
    raise exception 'no such board' using errcode = '22023';
  end if;
  return query
  with finished as (
    select a.* from public.challenge_attempts a
    where a.user_id is not null and a.finished_at is not null
  ),
  scored as (
    select a.user_id, sum(a.score)::integer as score, sum(a.ms)::bigint as ms, min(a.created_at) as at
    from finished a
    where p_board in ('day', 'week')
      and a.day between (case when p_board = 'day' then d else d - 6 end) and d
    group by a.user_id
    union all
    -- A run is the days played in a row; the one that reaches d or the day before is current.
    select r.user_id, count(*)::integer, 0::bigint, min(r.at)
    from (
      select a.user_id, a.day, a.created_at as at,
        a.day - (row_number() over (partition by a.user_id order by a.day))::integer as run
      from finished a
      where p_board = 'streak' and a.day <= d
    ) r
    group by r.user_id, r.run
    having max(r.day) >= d - 1
  ),
  placed as (
    select s.user_id, s.score, s.ms,
      (rank() over (order by s.score desc, s.ms, s.at))::integer as place
    from scored s
  )
  select p.place,
    case when public.challenge_named(p.user_id)
      then coalesce(nullif(btrim(pr.display_name), ''), 'Anonymous') else 'Anonymous' end,
    p.score,
    case when p_board = 'streak' then null else p.ms end,
    coalesce(p.user_id = auth.uid(), false)
  from placed p
  left join public.profiles pr on pr.id = p.user_id
  where p.place <= 50 or p.user_id = auth.uid()
  order by p.place, p.user_id;
end $$;

/**
 * Practice: up to `p_count` rounds (at most twenty), as challenge_view shows them before a move,
 * from every live round but those a day or try still open holds; of one kind when `p_kind` names
 * it, none of `p_exclude`. For a signed-in player, those due first, then those never played, then
 * the rest; at random within each.
 */
create or replace function public.challenge_practice(
  p_count integer default 10, p_kind text default null, p_exclude uuid[] default '{}'
) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.challenge_view(x.q, '[]'::jsonb) order by x.tier, x.due, x.r), '[]'::jsonb)
  from (
    select q,
      case when h.due_at <= now() then 0 when h.round_id is null then 1 else 2 end as tier,
      case when h.due_at <= now() then h.due_at end as due,
      random() as r
    from public.challenge_rounds q
    left join public.challenge_history h on h.round_id = q.id and h.user_id = auth.uid()
    where q.removed_at is null
      and (p_kind is null or q.kind = p_kind)
      and not (q.id = any (coalesce(p_exclude, '{}')))
      and not public.challenge_round_open(q.id)
    order by tier, due nulls last, r
    limit greatest(1, least(coalesce(p_count, 10), 20))
  ) x;
$$;

/**
 * A signed-in player's totals: rounds played and played well, how many are due again, the same by
 * kind, and whether they are named on the boards (`named`). Null for a guest.
 */
create or replace function public.challenge_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'played', count(h.*), 'good', count(h.*) filter (where h.points >= 2),
    'due', count(h.*) filter (where h.due_at <= now() and not public.challenge_round_open(h.round_id)),
    'named', public.challenge_named(auth.uid()),
    'kinds', coalesce((
      select jsonb_object_agg(k.kind, jsonb_build_object('played', k.played, 'good', k.good))
      from (
        select q.kind, count(*) as played, count(*) filter (where h2.points >= 2) as good
        from public.challenge_history h2
        join public.challenge_rounds q on q.id = h2.round_id
        where h2.user_id = auth.uid()
        group by q.kind
      ) k), '{}'::jsonb)) end
  from public.challenge_history h
  where h.user_id = auth.uid();
$$;

/**
 * An admin deals an open day again: every place when `p_round` is null, else the place that round
 * holds. Fresh rounds, none of the day's own, at random. Tries already begun keep what they were
 * dealt. Answers the day's rounds as they now stand.
 */
create function public.reshuffle_challenge_day(p_day date, p_round uuid default null) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  one uuid;
  seed text := gen_random_uuid()::text;
  at integer;
begin
  if not public.has_role('admin') then raise exception 'only an admin may deal a challenge again' using errcode = '42501'; end if;
  if not public.challenge_day_open(p_day) then raise exception 'not a day still open' using errcode = '22023'; end if;
  ids := public.challenge_draw(p_day);
  if ids is null then raise exception 'no challenge that day' using errcode = '22023'; end if;
  for i in 1 .. cardinality(ids) loop
    if p_round is not null and ids[i] <> p_round then continue; end if;
    one := public.challenge_pick(p_day, i, ids, seed);
    if one is not null then ids[i] := one; end if;
  end loop;
  if p_round is not null then
    at := array_position((select round_ids from public.challenge_days where day = p_day), p_round);
    if at is null then raise exception 'not a round of that day' using errcode = '22023'; end if;
  end if;
  update public.challenge_days set round_ids = ids where day = p_day;
  return ids;
end $$;

/**
 * An admin removes a round found wrong: it is drawn no more, and each day still open that holds it
 * is dealt a fresh round in its place. Tries and history that hold it keep it.
 */
create function public.remove_challenge_round(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d date;
begin
  if not public.has_role('admin') then raise exception 'only an admin may remove a challenge' using errcode = '42501'; end if;
  update public.challenge_rounds set removed_at = now(), updated_at = now() where id = p_id and removed_at is null;
  if not found and not exists (select 1 from public.challenge_rounds where id = p_id) then
    raise exception 'no such round' using errcode = '22023';
  end if;
  for d in select cd.day from public.challenge_days cd
      where p_id = any (cd.round_ids) and public.challenge_day_open(cd.day) loop
    perform public.reshuffle_challenge_day(d, p_id);
  end loop;
end $$;

drop function public.set_challenge_round_state(uuid, text);

-- Being named on the boards is the player's own setting, kept with the rest of their choices.
alter table public.preferences drop constraint preferences_key_check;
alter table public.preferences add constraint preferences_key_check
  check (key ~ '^(notify|email)\.[a-z][a-z0-9.-]{0,60}$' or key in ('practice.midpoint', 'history.paused', 'challenges.named'));

create or replace function public.set_preference(p_key text, p_value jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then raise exception 'no such account' using errcode = '42501'; end if;
  if p_key is null or not (
    p_key ~ '^(notify|email)\.[a-z][a-z0-9.-]{0,60}$'
    or (p_key in ('practice.midpoint', 'history.paused', 'challenges.named') and jsonb_typeof(p_value) = 'boolean')
  ) then
    raise exception 'no such setting' using errcode = '22023';
  end if;
  if not exists (select 1 from public.preferences where user_id = me and key = p_key) then
    perform pg_advisory_xact_lock(hashtext('set_preference:' || me::text));
    if (select count(*) from public.preferences where user_id = me) >= 100 then
      raise exception 'one hundred settings' using errcode = '54000';
    end if;
  end if;
  insert into public.preferences (user_id, key, value)
  values (me, p_key, p_value)
  on conflict (user_id, key) do update
    set value = excluded.value, updated_at = now();
end;
$$;

revoke all on function public.challenge_place_kinds(date, integer), public.challenge_pick(date, integer, uuid[], text),
  public.challenge_named(uuid), public.reshuffle_challenge_day(date, uuid), public.remove_challenge_round(uuid)
  from public, anon, authenticated;
grant execute on function public.reshuffle_challenge_day(date, uuid), public.remove_challenge_round(uuid)
  to authenticated, service_role;
grant execute on function public.challenge_place_kinds(date, integer), public.challenge_pick(date, integer, uuid[], text),
  public.challenge_named(uuid)
  to service_role;
