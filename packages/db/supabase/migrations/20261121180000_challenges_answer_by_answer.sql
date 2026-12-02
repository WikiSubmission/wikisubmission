-- A challenge answers each question the moment it is answered, and practice never runs out.
--
-- A day's try was marked whole, after the fifth answer, so a player learned nothing until the
-- end. Now a try is begun on the first question (challenge_start) and each answer is marked as it
-- is given (challenge_answer): right or wrong, the right choice, why, and what shows it. An answer
-- given is kept and cannot be given again, so seeing one never helps the next try at it; the try
-- is timed by the server, from its start to its last answer, rather than by the client. A try left
-- partway is resumed where it stopped. The boards count finished tries alone.
--
-- Practice drew only the questions of days that were over, so on a pool's first day there was
-- none, and five at a time. It now draws from every approved question except those of a day still
-- open, which are the only answers not yet out, as many as asked for, of one format when asked,
-- leaving out those already seen.

drop function public.challenge_submit(date, smallint[], integer);

alter table public.challenge_attempts
  add column finished_at timestamptz,
  alter column answers set default '{}',
  alter column correct set default 0,
  alter column ms set default 0,
  drop constraint challenge_attempts_answers_check;
alter table public.challenge_attempts
  add constraint challenge_attempts_answers_check check (cardinality(answers) <= 10);
-- The tries kept so far were marked whole, so each was finished when it was made.
update public.challenge_attempts set finished_at = created_at where finished_at is null;
comment on column public.challenge_attempts.finished_at is 'When the last answer was given; null while the try is under way. The boards count finished tries alone.';
comment on column public.challenge_attempts.ms is 'From the try''s start to its last answer, by the server''s clock.';

/** Whether a question belongs to a day still open, whose answers are not out yet. */
create function public.challenge_question_open(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.challenge_days cd
    where p_id = any (cd.question_ids) and public.challenge_day_open(cd.day));
$$;

create or replace function public.challenge_standing(p_day date, p_correct integer, p_ms integer, p_at timestamptz)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'rank', 1 + count(*) filter (where a.correct > p_correct
      or (a.correct = p_correct and a.ms < p_ms)
      or (a.correct = p_correct and a.ms = p_ms and a.created_at < p_at)),
    'players', count(*))
  from public.challenge_attempts a
  where a.day = p_day and a.user_id is not null and a.finished_at is not null;
$$;

/**
 * A try as the player sees it: once finished, its result (`challenge_result`); while under way,
 * the try and the answers given so far, marked, so it resumes where it stopped.
 */
create function public.challenge_progress(p_attempt public.challenge_attempts, p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when p_attempt.finished_at is not null then jsonb_build_object(
      'attempt', p_attempt.id, 'result',
      public.challenge_result(p_attempt, p_ids, p_attempt.user_id is not null))
    else jsonb_build_object(
      'attempt', p_attempt.id,
      'marks', public.challenge_marked(p_ids[1:cardinality(p_attempt.answers)], p_attempt.answers))
  end;
$$;

/**
 * A day's challenge for anyone: its questions without their answers; for a signed-in player who
 * has begun it, their try (`challenge_progress`), so a second visit resumes or shows the result.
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
  return jsonb_build_object(
    'day', d, 'open', public.challenge_day_open(d), 'questions', public.challenge_shown(ids),
    'result', case when mine.finished_at is not null then public.challenge_result(mine, ids, true) end,
    'progress', case when mine.id is not null then public.challenge_progress(mine, ids) end);
end $$;

/**
 * Begins a try at an open day, or resumes one: a signed-in player's own; else the guest's try
 * named by `p_attempt`, which a player now signed in takes as theirs when they have none that
 * day; else a new one. Answers the try as `challenge_progress` does. A day that is over is not
 * played for a try; its answers are out, and `challenge_check` marks them.
 */
create function public.challenge_start(p_day date, p_attempt uuid default null) returns jsonb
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
      insert into public.challenge_attempts (day, user_id) values (p_day, auth.uid())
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
      insert into public.challenge_attempts (day) values (p_day) returning * into attempt;
    end if;
  end if;
  return public.challenge_progress(attempt, ids);
end $$;

/**
 * Answers the next question of a try with the index of the choice taken, and marks it at once:
 * whether it was right, the right choice, why, and what shows it. An answer given stands. With
 * the last, the try is finished, timed from its start, and its result comes too. A signed-in
 * player's try answers to them alone; a guest's to whoever holds its id.
 */
create function public.challenge_answer(p_attempt uuid, p_choice smallint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  attempt public.challenge_attempts;
  ids uuid[];
  n integer;
  q public.challenge_questions;
  right_choice boolean;
begin
  if p_choice is null or p_choice not between 0 and 3 then
    raise exception 'one of the four choices' using errcode = '22023';
  end if;
  select * into attempt from public.challenge_attempts where id = p_attempt for update;
  if attempt.id is null or (attempt.user_id is not null and attempt.user_id is distinct from auth.uid()) then
    raise exception 'no such try' using errcode = '22023';
  end if;
  select question_ids into ids from public.challenge_days where day = attempt.day;
  if attempt.finished_at is not null then
    return jsonb_build_object('done', true,
      'result', public.challenge_result(attempt, ids, attempt.user_id is not null));
  end if;
  n := cardinality(attempt.answers) + 1;
  select * into q from public.challenge_questions where id = ids[n];
  right_choice := q.answer = p_choice;
  update public.challenge_attempts
    set answers = answers || p_choice,
      correct = correct + case when right_choice then 1 else 0 end,
      finished_at = case when n = cardinality(ids) then now() end,
      ms = case when n = cardinality(ids)
        then least((extract(epoch from now() - created_at) * 1000)::integer, 86400000) else 0 end
    where id = p_attempt
    returning * into attempt;
  return jsonb_build_object(
    'index', n - 1, 'right', right_choice, 'answer', q.answer, 'chosen', p_choice,
    'explanation', q.explanation, 'evidence', q.evidence,
    'done', attempt.finished_at is not null,
    'result', case when attempt.finished_at is not null
      then public.challenge_result(attempt, ids, attempt.user_id is not null) end);
end $$;

/**
 * A guest's finished try, claimed by the player now signed in: it counts on the boards when its
 * day is still open, it is not a week old, and they have no try of their own that day. Their
 * result for the day either way, or null while they have none finished.
 */
create or replace function public.challenge_claim(p_claim uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  attempt public.challenge_attempts;
  ids uuid[];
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
  select question_ids into ids from public.challenge_days where day = attempt.day;
  return public.challenge_result(attempt, ids, true);
end $$;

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
    select a.user_id, sum(a.correct)::integer as score, sum(a.ms)::bigint as ms, min(a.created_at) as at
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
  select p.place, coalesce(nullif(btrim(pr.display_name), ''), 'Anonymous'), p.score,
    case when p_board = 'streak' then null else p.ms end,
    coalesce(p.user_id = auth.uid(), false)
  from placed p
  left join public.profiles pr on pr.id = p.user_id
  where p.place <= 50 or p.user_id = auth.uid()
  order by p.place, pr.display_name;
end $$;

/**
 * Practice: `p_count` questions (at most twenty) in no order, without their answers, from every
 * approved question but those of a day still open; of one format when `p_format` names it, and
 * none of `p_exclude`, the ones already seen.
 */
drop function public.challenge_practice(integer);
create function public.challenge_practice(
  p_count integer default 10, p_format text default null, p_exclude uuid[] default '{}'
) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select public.challenge_shown(coalesce(array_agg(x.id), '{}'))
  from (
    select q.id
    from public.challenge_questions q
    where q.state = 'approved'
      and (p_format is null or q.format = p_format)
      and not (q.id = any (coalesce(p_exclude, '{}')))
      and not public.challenge_question_open(q.id)
    order by random()
    limit greatest(1, least(coalesce(p_count, 10), 20))
  ) x;
$$;

/** Practice answered: marked like a day's try and kept by no one, for questions whose answers are out. */
create or replace function public.challenge_check(p_ids uuid[], p_answers smallint[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if cardinality(p_ids) is distinct from cardinality(p_answers) or cardinality(p_ids) > 20
    or exists (select 1 from unnest(p_answers) a where a is null or a not between 0 and 3) then
    raise exception 'one answer, of the four, for each question' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(p_ids) i(id)
    where not exists (select 1 from public.challenge_questions q where q.id = i.id and q.state = 'approved')
      or public.challenge_question_open(i.id)
  ) then
    raise exception 'a question that is not out yet' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'correct', (select count(*) from unnest(p_ids) with ordinality as i(id, n)
      join public.challenge_questions q on q.id = i.id where q.answer = p_answers[i.n]),
    'total', cardinality(p_ids),
    'questions', public.challenge_marked(p_ids, p_answers));
end $$;

revoke all on function public.challenge_question_open(uuid),
  public.challenge_progress(public.challenge_attempts, uuid[]),
  public.challenge_start(date, uuid), public.challenge_answer(uuid, smallint),
  public.challenge_practice(integer, text, uuid[])
  from public, anon, authenticated;
grant execute on function public.challenge_start(date, uuid), public.challenge_answer(uuid, smallint),
  public.challenge_practice(integer, text, uuid[])
  to anon, authenticated, service_role;
grant execute on function public.challenge_question_open(uuid),
  public.challenge_progress(public.challenge_attempts, uuid[])
  to service_role;
