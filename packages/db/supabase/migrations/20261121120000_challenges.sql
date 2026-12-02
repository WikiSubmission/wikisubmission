-- Challenges: a short daily set of questions on the Quran and Submission, the same set for every
-- player that day, scored on the server so the browser never holds the answers.
--
-- The questions are content, written ahead by `pnpm db ai:write challenges` (proposed), reviewed
-- by an admin on the dashboard (approved or retired), logged in content_changes and copied by
-- pnpm db sync. Three formats: the sura a verse comes from, the word a verse is missing, and a
-- question on what the Quran and the Library say, each answer one of four choices.
--
-- A day's set is drawn once, on its first read, from the approved questions not yet used, and
-- kept (challenge_days), so a question approved later never changes a day already played. A
-- player's day is their own calendar's, so the sets of yesterday, today and tomorrow in UTC are
-- open; earlier days stay readable, and count for nothing.
--
-- Anyone plays. A signed-in player's first try at a day counts on the boards; a guest's try is
-- kept unclaimed and returned as a claim, which the guest hands back on signing in within the
-- week to count it. Questions of days that are over, whose answers are already out, are the
-- practice pool, checked without being kept.

create table public.challenge_questions (
  id uuid primary key default public.uuid7(),
  format text not null check (format in ('sura', 'word', 'fact')),
  prompt text not null check (length(btrim(prompt)) between 1 and 1200),
  verse_key text check (verse_key ~ '^[0-9]{1,3}:[0-9]{1,3}$'),
  choices text[] not null check (
    cardinality(choices) = 4 and array_position(choices, null) is null
    and pg_column_size(choices) <= 1200),
  answer smallint not null check (answer between 0 and 3),
  explanation text not null default '' check (length(explanation) <= 600),
  evidence text[] not null default '{}' check (cardinality(evidence) <= 8),
  state text not null default 'proposed' check (state in ('proposed', 'approved', 'retired')),
  model text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint challenge_questions_verse check (format = 'fact' or verse_key is not null)
);
comment on table public.challenge_questions is 'The questions of the daily challenges: a format, a prompt, four choices and the one that is right, why, and the verses or passages that show it. Content, logged in content_changes; written ahead as proposed, approved or retired by an admin, read through the challenge functions, which never hand out an answer before it is given.';
comment on column public.challenge_questions.format is 'sura: which sura the verse in the prompt comes from. word: the word missing from the verse in the prompt. fact: a question on what the Quran and the Library say.';
comment on column public.challenge_questions.evidence is 'What shows the answer: verse keys ("5:2") or a Library place ("Appendix 1"), shown with the answer.';
create unique index challenge_questions_prompt on public.challenge_questions (format, md5(lower(btrim(prompt))));
create index challenge_questions_approved on public.challenge_questions (format) where state = 'approved';

alter table public.challenge_questions enable row level security;
revoke all on public.challenge_questions from anon, authenticated;
create policy "Admins read challenge questions" on public.challenge_questions
  for select to authenticated using ((select public.has_role('admin')));
grant select on public.challenge_questions to authenticated;
grant all on public.challenge_questions to service_role;
grant select on public.challenge_questions to drift_reader;
create trigger challenge_questions_record_changes after insert or delete or update on public.challenge_questions
  for each row execute function public.record_content_change();
create trigger challenge_questions_refuse_truncate before truncate on public.challenge_questions
  for each statement execute function public.refuse_content_truncate();

-- The set of each day, drawn on its first read. Runtime data, derived from the questions.
create table public.challenge_days (
  day date primary key,
  question_ids uuid[] not null check (cardinality(question_ids) between 1 and 10),
  created_at timestamptz not null default now()
);
comment on table public.challenge_days is 'Each day''s challenge, the questions drawn on its first read and kept, so later approvals never change a day. Read and written through the challenge functions alone.';
alter table public.challenge_days enable row level security;
revoke all on public.challenge_days from anon, authenticated;
grant all on public.challenge_days to service_role;

-- Each try at a day: a signed-in player's first, or a guest's, unclaimed until they sign in.
create table public.challenge_attempts (
  id uuid primary key default public.uuid7(),
  day date not null references public.challenge_days (day),
  user_id uuid references auth.users (id) on delete cascade,
  answers smallint[] not null check (cardinality(answers) between 1 and 10),
  correct smallint not null check (correct >= 0),
  ms integer not null check (ms >= 0),
  created_at timestamptz not null default now()
);
comment on table public.challenge_attempts is 'Tries at a day''s challenge: a player''s first, which the boards rank, or a guest''s, kept a week for them to claim on signing in. Read and written through the challenge functions alone.';
-- A guest's tries have no player, and nulls are distinct, so they never meet this.
create unique index challenge_attempts_player_day on public.challenge_attempts (user_id, day);
create index challenge_attempts_day on public.challenge_attempts (day, correct desc, ms);
create index challenge_attempts_unclaimed on public.challenge_attempts (created_at) where user_id is null;
alter table public.challenge_attempts enable row level security;
revoke all on public.challenge_attempts from anon, authenticated;
grant all on public.challenge_attempts to service_role;

/** Whether a day's try counts: yesterday, today or tomorrow in UTC, so every calendar's today. */
create function public.challenge_day_open(p_day date) returns boolean
language sql stable set search_path = '' as $$
  select p_day between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date + 1;
$$;

/**
 * A day's questions, drawn and kept on the first read of an open day: five, two of each verse
 * format and one fact where the pool allows, the approved questions no day has used first, in an
 * order the day alone decides. Null when the day is not open and was never drawn, or there are
 * not five approved questions.
 */
create function public.challenge_draw(p_day date) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  picked uuid[];
  want constant integer := 5;
begin
  select question_ids into picked from public.challenge_days where day = p_day;
  if picked is not null or not public.challenge_day_open(p_day) then return picked; end if;
  with used as (
    select distinct unnest(question_ids) as id from public.challenge_days
  ),
  pool as (
    select q.id, q.format, (u.id is not null) as used,
      row_number() over (partition by q.format order by (u.id is not null), md5(p_day::text || q.id::text)) as nth
    from public.challenge_questions q
    left join used u on u.id = q.id
    where q.state = 'approved'
  ),
  -- Two of each verse format and one fact first, then whatever is left, unused before used.
  ranked as (
    select p.id,
      case when (p.format in ('sura', 'word') and p.nth <= 2) or (p.format = 'fact' and p.nth <= 1)
        then 0 else 1 end as tier,
      p.used
    from pool p
  ),
  chosen as (
    select r.id from ranked r order by r.tier, r.used, md5(p_day::text || r.id::text) limit want
  )
  select array_agg(c.id order by md5(p_day::text || 'order' || c.id::text)) into picked from chosen c;
  if coalesce(cardinality(picked), 0) < want then return null; end if;
  insert into public.challenge_days (day, question_ids) values (p_day, picked)
    on conflict (day) do nothing;
  select question_ids into picked from public.challenge_days where day = p_day;
  return picked;
end $$;

/** Questions as a player sees them before answering: no answer, no explanation. */
create function public.challenge_shown(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'format', q.format, 'prompt', q.prompt, 'verse_key', q.verse_key, 'choices', q.choices)
    order by i.n), '[]'::jsonb)
  from unnest(p_ids) with ordinality as i(id, n)
  join public.challenge_questions q on q.id = i.id;
$$;

/** Questions with their answers against a player's: which was right, why, and what shows it. */
create function public.challenge_marked(p_ids uuid[], p_answers smallint[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'answer', q.answer, 'chosen', p_answers[i.n], 'explanation', q.explanation,
      'evidence', q.evidence)
    order by i.n), '[]'::jsonb)
  from unnest(p_ids) with ordinality as i(id, n)
  join public.challenge_questions q on q.id = i.id;
$$;

/**
 * Where a try stands among the signed-in players' of its day: more right first, then faster,
 * then earlier. A guest's is where it would stand. With the number of players that day.
 */
create function public.challenge_standing(p_day date, p_correct integer, p_ms integer, p_at timestamptz)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'rank', 1 + count(*) filter (where a.correct > p_correct
      or (a.correct = p_correct and a.ms < p_ms)
      or (a.correct = p_correct and a.ms = p_ms and a.created_at < p_at)),
    'players', count(*))
  from public.challenge_attempts a
  where a.day = p_day and a.user_id is not null;
$$;

/** A try as the player sees it once answered. */
create function public.challenge_result(p_attempt public.challenge_attempts, p_ids uuid[], p_counted boolean)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'day', p_attempt.day, 'correct', p_attempt.correct, 'total', cardinality(p_ids), 'ms', p_attempt.ms,
    'counted', p_counted,
    'claim', case when p_attempt.user_id is null then p_attempt.id end,
    'questions', public.challenge_marked(p_ids, p_attempt.answers))
    || public.challenge_standing(p_attempt.day, p_attempt.correct, p_attempt.ms, p_attempt.created_at);
$$;

/**
 * A day's challenge for anyone: its questions without their answers, and for a signed-in player
 * who has played it, their result, so a second visit shows it rather than a fresh start. Today in
 * UTC when no day is given. Null when there is no set that day.
 */
create function public.challenge_set(p_day date default null) returns jsonb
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
    'result', case when mine.id is not null then public.challenge_result(mine, ids, true) end);
end $$;

/**
 * Answers a day's challenge: each of `p_answers` the index of the choice taken, in the set's
 * order, `p_ms` how long it took. A signed-in player's first try at an open day counts, and a
 * later one answers that first try again; a guest's try at an open day is kept to be claimed. A
 * day that is over is marked and kept by no one.
 */
create function public.challenge_submit(p_day date, p_answers smallint[], p_ms integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  right_count integer;
  attempt public.challenge_attempts;
  counted boolean := false;
begin
  select question_ids into ids from public.challenge_days where day = p_day;
  if ids is null then raise exception 'no challenge that day' using errcode = '22023'; end if;
  if cardinality(p_answers) is distinct from cardinality(ids)
    or exists (select 1 from unnest(p_answers) a where a is null or a not between 0 and 3) then
    raise exception 'one answer, of the four, for each question' using errcode = '22023';
  end if;
  select count(*) into right_count
    from unnest(ids) with ordinality as i(id, n)
    join public.challenge_questions q on q.id = i.id
    where q.answer = p_answers[i.n];
  attempt.day := p_day;
  attempt.answers := p_answers;
  attempt.correct := right_count;
  attempt.ms := least(greatest(coalesce(p_ms, 0), 0), 86400000);
  attempt.created_at := now();
  if public.challenge_day_open(p_day) then
    -- A guest's try a week old was never claimed; it goes.
    delete from public.challenge_attempts where user_id is null and created_at < now() - interval '7 days';
    if auth.uid() is not null then
      insert into public.challenge_attempts (day, user_id, answers, correct, ms)
        values (p_day, auth.uid(), attempt.answers, attempt.correct, attempt.ms)
        on conflict (user_id, day) do nothing
        returning * into attempt;
      counted := attempt.id is not null;
      if not counted then
        select * into attempt from public.challenge_attempts where user_id = auth.uid() and day = p_day;
        counted := true;
      end if;
    else
      insert into public.challenge_attempts (day, answers, correct, ms)
        values (p_day, attempt.answers, attempt.correct, attempt.ms)
        returning * into attempt;
    end if;
  else
    attempt.user_id := auth.uid();
  end if;
  return public.challenge_result(attempt, ids, counted);
end $$;

/**
 * A guest's try, claimed by the player now signed in: it counts on the boards when its day is
 * still open, it is not a week old, and they have no try of their own that day. Their result for
 * the day either way.
 */
create function public.challenge_claim(p_claim uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  attempt public.challenge_attempts;
  ids uuid[];
begin
  if auth.uid() is null then raise exception 'sign in to claim a try' using errcode = '42501'; end if;
  select * into attempt from public.challenge_attempts where id = p_claim;
  if attempt.id is null then return null; end if;
  if attempt.user_id is null and public.challenge_day_open(attempt.day)
    and attempt.created_at > now() - interval '7 days'
    and not exists (select 1 from public.challenge_attempts
      where user_id = auth.uid() and day = attempt.day) then
    update public.challenge_attempts set user_id = auth.uid() where id = p_claim and user_id is null;
  end if;
  select * into attempt from public.challenge_attempts where user_id = auth.uid() and day = attempt.day;
  if attempt.id is null then return null; end if;
  select question_ids into ids from public.challenge_days where day = attempt.day;
  return public.challenge_result(attempt, ids, true);
end $$;

/**
 * A board: 'day', the day's players by how many they got right, then how fast; 'week', the seven
 * days to `p_day` by the sum of both; 'streak', the days in a row each player has played to
 * `p_day` or the day before. The best fifty, then the viewer's own place when it is further down.
 * Names are the players' display names.
 */
create function public.challenge_board(p_board text, p_day date default null)
returns table (place integer, name text, score integer, ms bigint, viewer boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  d date := coalesce(p_day, (now() at time zone 'utc')::date);
begin
  if p_board not in ('day', 'week', 'streak') then
    raise exception 'no such board' using errcode = '22023';
  end if;
  return query
  with scored as (
    select a.user_id, sum(a.correct)::integer as score, sum(a.ms)::bigint as ms, min(a.created_at) as at
    from public.challenge_attempts a
    where a.user_id is not null
      and p_board in ('day', 'week')
      and a.day between (case when p_board = 'day' then d else d - 6 end) and d
    group by a.user_id
    union all
    -- A run is the days played in a row; the one that reaches d or the day before is current.
    select r.user_id, count(*)::integer, 0::bigint, min(r.at)
    from (
      select a.user_id, a.day, a.created_at as at,
        a.day - (row_number() over (partition by a.user_id order by a.day))::integer as run
      from public.challenge_attempts a
      where p_board = 'streak' and a.user_id is not null and a.day <= d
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
 * Practice: `p_count` questions (at most twenty) of days that are over, whose answers are out
 * already, in no order, without their answers.
 */
create function public.challenge_practice(p_count integer default 5) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select public.challenge_shown(coalesce(array_agg(x.id), '{}'))
  from (
    select q.id
    from public.challenge_questions q
    where q.state = 'approved'
      and exists (select 1 from public.challenge_days cd
        where q.id = any (cd.question_ids) and cd.day < (now() at time zone 'utc')::date - 1)
    order by random()
    limit greatest(1, least(coalesce(p_count, 5), 20))
  ) x;
$$;

/** Practice answered: marked like a day's try and kept by no one, for questions of days over. */
create function public.challenge_check(p_ids uuid[], p_answers smallint[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if cardinality(p_ids) is distinct from cardinality(p_answers) or cardinality(p_ids) > 20
    or exists (select 1 from unnest(p_answers) a where a is null or a not between 0 and 3) then
    raise exception 'one answer, of the four, for each question' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(p_ids) i(id)
    where not exists (
      select 1 from public.challenge_questions q
      join public.challenge_days cd on q.id = any (cd.question_ids)
      where q.id = i.id and q.state = 'approved' and cd.day < (now() at time zone 'utc')::date - 1)
  ) then
    raise exception 'a question that is not out yet' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'correct', (select count(*) from unnest(p_ids) with ordinality as i(id, n)
      join public.challenge_questions q on q.id = i.id where q.answer = p_answers[i.n]),
    'total', cardinality(p_ids),
    'questions', public.challenge_marked(p_ids, p_answers));
end $$;

/** An admin's edit of a question: its words, choices, answer, why and what shows it. */
create function public.save_challenge_question(
  p_id uuid, p_prompt text, p_choices text[], p_answer smallint, p_explanation text, p_evidence text[]
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may edit a challenge' using errcode = '42501'; end if;
  if (select count(distinct lower(btrim(c))) from unnest(p_choices) c) <> 4 then
    raise exception 'four different choices' using errcode = '22023';
  end if;
  update public.challenge_questions
    set prompt = btrim(p_prompt), choices = (select array_agg(btrim(c) order by n) from unnest(p_choices) with ordinality as x(c, n)),
      answer = p_answer, explanation = btrim(coalesce(p_explanation, '')),
      evidence = coalesce(p_evidence, '{}'), updated_at = now()
    where id = p_id;
  if not found then raise exception 'no such question' using errcode = '22023'; end if;
end $$;

/** An admin approves a question for the daily sets, retires it, or sends it back to proposed. */
create function public.set_challenge_question_state(p_id uuid, p_state text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may approve or retire a challenge' using errcode = '42501'; end if;
  if p_state not in ('proposed', 'approved', 'retired') then raise exception 'no such state' using errcode = '22023'; end if;
  update public.challenge_questions set state = p_state, updated_at = now() where id = p_id;
  if not found then raise exception 'no such question' using errcode = '22023'; end if;
end $$;

-- A function is born executable by PUBLIC whatever the schema's defaults say. The helpers are the
-- functions' own; the browser calls the rest.
revoke all on function public.challenge_day_open(date), public.challenge_draw(date),
  public.challenge_shown(uuid[]), public.challenge_marked(uuid[], smallint[]),
  public.challenge_standing(date, integer, integer, timestamptz),
  public.challenge_result(public.challenge_attempts, uuid[], boolean),
  public.challenge_set(date), public.challenge_submit(date, smallint[], integer),
  public.challenge_claim(uuid), public.challenge_board(text, date), public.challenge_practice(integer),
  public.challenge_check(uuid[], smallint[]),
  public.save_challenge_question(uuid, text, text[], smallint, text, text[]),
  public.set_challenge_question_state(uuid, text)
  from public, anon, authenticated;
grant execute on function public.challenge_set(date), public.challenge_submit(date, smallint[], integer),
  public.challenge_board(text, date), public.challenge_practice(integer),
  public.challenge_check(uuid[], smallint[])
  to anon, authenticated, service_role;
grant execute on function public.challenge_claim(uuid),
  public.save_challenge_question(uuid, text, text[], smallint, text, text[]),
  public.set_challenge_question_state(uuid, text)
  to authenticated, service_role;
grant execute on function public.challenge_day_open(date), public.challenge_draw(date),
  public.challenge_shown(uuid[]), public.challenge_marked(uuid[], smallint[]),
  public.challenge_standing(date, integer, integer, timestamptz),
  public.challenge_result(public.challenge_attempts, uuid[], boolean)
  to service_role;
