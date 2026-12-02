-- The Daily reading's challenge gives way to a deck of cards (docs/Features/daily-reading.md). A
-- day holds six to ten cards, each a front, a back, the verses it rests on and up to two deeper
-- cards that go further into the Quran. There is no score and nothing judged on the server: the
-- answer ships with the card. Everything the challenge needed goes: its rounds, tries and history,
-- every function it called, the day's round list and length, and the opt-in to be named on its
-- boards. A day written before keeps no cards and so is not ready, and the writer writes it again.
--
-- Two smaller changes ride along. job_health() reports the first date from today (UTC) on which
-- the Daily is not ready, and the state of the week ahead, in place of a count over fourteen days
-- that read a day with no study, or today missing, as written. And a writer's daily dollars hold
-- across instances: a claim reserves the most its job may cost in the transaction that takes it,
-- counted with what has been spent, the finish settles it with what was spent, and a job that
-- fails or is left running releases it.

-- ---------------------------------------------------------------------------------------------
-- The checks the day keeps, on a helper of their own now that the challenge's go

/** A verse key as JSON: a string of sura and verse numbers. Whether the verse exists is the writer's to check. */
create function public.verse_key_ok(v jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  return v is not null and jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^[0-9]{1,3}:[0-9]{1,3}$';
end $$;

create or replace function public.day_reading_ok(r jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  a text[];
  b text[];
begin
  if r is null or jsonb_typeof(r) <> 'object'
    or not public.verse_key_ok(r->'from') or not public.verse_key_ok(r->'to')
    or coalesce(jsonb_typeof(r->'why'), '') <> 'string' or length(btrim(r->>'why')) not between 1 and 200 then
    return false;
  end if;
  a := string_to_array(r->>'from', ':');
  b := string_to_array(r->>'to', ':');
  return a[1] = b[1] and a[1]::integer between 1 and 114 and a[2]::integer >= 1
    and b[2]::integer between a[2]::integer and a[2]::integer + 39;
end $$;

create or replace function public.day_study_ok(s jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  e jsonb;
begin
  if s is null or jsonb_typeof(s) <> 'object' then return false; end if;
  if s ? 'context' and (coalesce(jsonb_typeof(s->'context'), '') <> 'string'
    or length(btrim(s->>'context')) not between 40 and 900) then
    return false;
  end if;
  if coalesce(jsonb_typeof(s->'paragraphs'), '') <> 'array' or jsonb_array_length(s->'paragraphs') not between 2 and 6 then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements(s->'paragraphs') x
    where jsonb_typeof(x) <> 'string' or length(btrim(x #>> '{}')) not between 40 and 900) then
    return false;
  end if;
  if coalesce(jsonb_typeof(s->'quotes'), '') <> 'array' or jsonb_array_length(s->'quotes') > 3 then return false; end if;
  for e in select x from jsonb_array_elements(s->'quotes') x loop
    if not public.verse_key_ok(e->'key') or coalesce(jsonb_typeof(e->'text'), '') <> 'string'
      or length(btrim(e->>'text')) not between 1 and 600 then
      return false;
    end if;
    -- The paragraph a quote follows, by index; without one it goes at the end.
    if e ? 'after' and not (jsonb_typeof(e->'after') = 'number' and (e->>'after') ~ '^[0-9]+$'
      and (e->>'after')::integer between 0 and 5) then
      return false;
    end if;
  end loop;
  if s ? 'further' then
    if coalesce(jsonb_typeof(s->'further'), '') <> 'array' or jsonb_array_length(s->'further') > 3 then return false; end if;
    if exists (select 1 from jsonb_array_elements(s->'further') x where not public.day_reading_ok(x)) then
      return false;
    end if;
  end if;
  return true;
end $$;

/**
 * One card: a front of 10 to 160 characters, a back of 20 to 320, one to three different verse
 * keys, and nothing else. A day's card (`p_top`) also holds `deeper`, up to two cards of the same
 * shape that hold no deeper cards of their own.
 */
create function public.day_card_ok(c jsonb, p_top boolean) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if c is null or jsonb_typeof(c) <> 'object' then return false; end if;
  if exists (select 1 from jsonb_object_keys(c) k where k not in ('front', 'back', 'verses', 'deeper')) then
    return false;
  end if;
  if coalesce(jsonb_typeof(c->'front'), '') <> 'string' or length(btrim(c->>'front')) not between 10 and 160 then
    return false;
  end if;
  if coalesce(jsonb_typeof(c->'back'), '') <> 'string' or length(btrim(c->>'back')) not between 20 and 320 then
    return false;
  end if;
  if coalesce(jsonb_typeof(c->'verses'), '') <> 'array' or jsonb_array_length(c->'verses') not between 1 and 3 then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements(c->'verses') v where not public.verse_key_ok(v))
    or (select count(distinct v) from jsonb_array_elements(c->'verses') v) <> jsonb_array_length(c->'verses') then
    return false;
  end if;
  if not p_top then return not c ? 'deeper'; end if;
  if coalesce(jsonb_typeof(c->'deeper'), '') <> 'array' or jsonb_array_length(c->'deeper') > 2 then
    return false;
  end if;
  return not exists (select 1 from jsonb_array_elements(c->'deeper') d where not public.day_card_ok(d, false));
end $$;

/** A day's cards: six to ten good cards (`day_card_ok`), no two with the same front. */
create function public.day_cards_ok(cards jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if cards is null or jsonb_typeof(cards) <> 'array' or jsonb_array_length(cards) not between 6 and 10 then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements(cards) c where not public.day_card_ok(c, true)) then
    return false;
  end if;
  return (select count(distinct lower(btrim(c->>'front'))) from jsonb_array_elements(cards) c)
    = jsonb_array_length(cards);
end $$;

-- As day_study_ok: for the table's checks and the signed-in, never anon.
revoke all on function public.verse_key_ok(jsonb), public.day_card_ok(jsonb, boolean), public.day_cards_ok(jsonb)
  from public, anon, authenticated;
grant execute on function public.verse_key_ok(jsonb), public.day_card_ok(jsonb, boolean), public.day_cards_ok(jsonb)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- The challenge goes

drop function public.write_quran_day(jsonb, jsonb, text, text, boolean);
drop function public.challenge_set(date);
drop function public.challenge_start(date, uuid);
drop function public.challenge_move(uuid, jsonb);
drop function public.challenge_try(uuid, jsonb);
drop function public.challenge_claim(uuid);
drop function public.challenge_board(text, date);
drop function public.challenge_practice(integer, text, uuid[]);
drop function public.challenge_stats();
drop function public.challenge_open_days();
drop function public.challenge_day_open(date);
drop function public.challenge_round_open(uuid);
drop function public.challenge_draw(date);
drop function public.challenge_named(uuid);
drop function public.challenge_record(uuid, integer);
drop function public.challenge_standing(date, integer, integer, timestamptz);
drop function public.challenge_sheet(date, uuid[], public.challenge_attempts);
drop function public.challenge_result(public.challenge_attempts, integer);
drop function public.challenge_views(uuid[], jsonb);
drop function public.challenge_view(public.challenge_rounds, jsonb);
drop function public.challenge_shuffle(text, integer);
drop function public.challenge_move_index(jsonb, integer, integer);
drop function public.challenge_move_indexes(jsonb, integer, integer, integer, boolean);
drop function public.save_challenge_round(uuid, jsonb, text, text[]);
drop function public.reshuffle_challenge_day(date, uuid);
drop function public.remove_challenge_round(uuid);

-- Their policies, indexes and triggers go with them; the tries hold the only key to quran_days.
drop table public.challenge_history;
drop table public.challenge_attempts;
drop table public.challenge_rounds;

-- Used by the rounds' own check, so after the table.
drop function public.challenge_body_ok(text, jsonb);
drop function public.challenge_signature(text, jsonb);
drop function public.challenge_strings(jsonb, integer, integer);
drop function public.challenge_key_ok(jsonb);
drop function public.challenge_index_ok(jsonb, integer, integer);

-- The opt-in to be named on the boards. Runtime rows, so they go with the setting.
delete from public.preferences where key = 'challenges.named';
alter table public.preferences drop constraint preferences_key_check;
alter table public.preferences add constraint preferences_key_check check (
  key ~ '^(notify|email)\.[a-z][a-z0-9.-]{0,60}$' or key in ('practice.midpoint', 'history.paused')
);

create or replace function public.set_preference(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then raise exception 'no such account' using errcode = '42501'; end if;
  if p_key is null or not (
    p_key ~ '^(notify|email)\.[a-z][a-z0-9.-]{0,60}$'
    or (p_key in ('practice.midpoint', 'history.paused') and jsonb_typeof(p_value) = 'boolean')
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

-- ---------------------------------------------------------------------------------------------
-- The day's cards

alter table public.quran_days
  drop column round_ids,
  drop column rounds,
  add column cards jsonb not null default '[]'::jsonb
    constraint quran_days_cards_check check (cards = '[]'::jsonb or public.day_cards_ok(cards));

comment on table public.quran_days is 'The Daily reading, one day a date for everyone: its title (theme), kind (a passage or a topic), cover, passage, study, cards, and the verse and reminder the Daily verse sends. A day is ready with its study and its cards. Content, written ahead by the ai service''s writer and logged in content_changes; read by the Daily reading, the notify worker and the Quran front page.';
comment on column public.quran_days.kind is 'passage: one passage chosen for its subject, read whole. topic: a subject across the Quran, from several passages. Every day draws from one hand-written list, with no shape to the week.';
comment on column public.quran_days.study is 'The Learn sheet: {context?, paragraphs, quotes: [{key, text, after?}], further?: [{from, to, why}]} (day_study_ok). Null on a day not yet written whole.';
comment on column public.quran_days.cards is 'The day''s deck, gone through in order: six to ten [{front, back, verses: [key], deeper: [{front, back, verses}]}], a front at most 160 characters, a back at most 320, one to three verses each, up to two deeper cards a card (day_cards_ok). A top card rests on the day''s reading; a deeper card may go anywhere in the Quran. No score: the answer is the back. Empty on a day written before the cards, which is not ready.';
comment on column public.quran_days.edited_at is 'When a person last edited the day; the writer''s schedule never writes over it.';

/**
 * The service writes a day of Today with its cards, upserted. A day a person edited is kept unless
 * `p_force`, which writes over it and clears `edited_at`. A day without good cards is refused, so
 * the writer never saves one that is not ready. Answers 'written' or 'kept'.
 */
create function public.write_quran_day(p_day jsonb, p_model text, p_prompt_version text, p_force boolean default false)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  d date := (p_day->>'date')::date;
  edited timestamptz;
begin
  if not public.day_cards_ok(p_day->'cards') then
    raise exception 'a day is written with six to ten good cards' using errcode = '23514';
  end if;
  perform set_config('ws.actor', 'ai writer today', true);
  select q.edited_at into edited from public.quran_days q where q.date = d for update;
  if edited is not null and not p_force then return 'kept'; end if;
  insert into public.quran_days as q (date, kind, theme, cover_chapter, passage_from, passage_to, study, cards,
      verse_id, heading, reminder, model, prompt_version, written_at, edited_at)
    values (d, p_day->>'kind', p_day->>'theme', (p_day->>'cover_chapter')::smallint,
      p_day->>'passage_from', p_day->>'passage_to', p_day->'study', p_day->'cards', p_day->>'verse_id',
      p_day->>'heading', p_day->>'reminder', p_model, p_prompt_version, now(), null)
  on conflict (date) do update set kind = excluded.kind, theme = excluded.theme,
    cover_chapter = excluded.cover_chapter, passage_from = excluded.passage_from,
    passage_to = excluded.passage_to, study = excluded.study, cards = excluded.cards,
    verse_id = excluded.verse_id, heading = excluded.heading, reminder = excluded.reminder,
    model = excluded.model, prompt_version = excluded.prompt_version, written_at = now(), edited_at = null;
  return 'written';
end $$;

revoke all on function public.write_quran_day(jsonb, text, text, boolean) from public, anon, authenticated;
grant execute on function public.write_quran_day(jsonb, text, text, boolean) to service_role;

-- ---------------------------------------------------------------------------------------------
-- What job_health() says of the days

/**
 * The scheduled work's state for /health/jobs, anon's to read: times and verdicts, nothing
 * private. `days` says the first date from today (UTC) on which the Daily is not ready, which a
 * finite table always has, the state of today and the six days after it (`ready`, `missing`,
 * `no_study` or `few_cards`), and the last ready day.
 */
create or replace function public.job_health() returns jsonb
  language sql stable security definer set search_path = '' as $$
  with notify_ok as (
    select r.started_at from public.notification_runs r
    where r.ok order by r.started_at desc limit 1
  ),
  today as (select (now() at time zone 'UTC')::date as d),
  span as (
    select g::date as date,
      case when q.date is null then 'missing'
        when q.study is null then 'no_study'
        when jsonb_array_length(q.cards) < 6 then 'few_cards'
        else 'ready' end as state
    from today
    cross join generate_series(today.d,
      greatest(today.d + 6, (select max(x.date) from public.quran_days x) + 1), interval '1 day') g
    left join public.quran_days q on q.date = g::date
  )
  select jsonb_build_object(
    'now', now(),
    'notify', jsonb_build_object(
      'seen_at', (select w.seen_at from public.notification_worker w where w.id = 'notify'),
      'failed_in_a_row', (select count(*) from public.notification_runs r
        where not r.ok and r.started_at > coalesce((select started_at from notify_ok), '-infinity')),
      'last_failed_at', (select r.finished_at from public.notification_runs r
        where not r.ok order by r.started_at desc limit 1),
      'oldest_overdue_at', (select min(greatest(d.due_at, coalesce(d.next_attempt_at, d.due_at)))
        from public.notification_deliveries d
        where d.status = 'pending' and d.due_at <= now()
          and coalesce(d.next_attempt_at, d.due_at) <= now()),
      'missed_today', (select count(*) from public.notification_deliveries d
        where d.status = 'missed' and not d.test
          and d.due_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')),
    'index', (select jsonb_build_object('finished_at', r.finished_at, 'ok', r.ok,
        'documents_only', not r.ok and r.documents_failed > 0
          and r.documents_failed = jsonb_array_length(r.detail),
        'succeeded_at', (select max(g.finished_at) from public.ai_runs g
          where g.finished_at is not null and (g.ok or (g.documents_failed > 0
            and g.documents_failed = jsonb_array_length(g.detail)))))
      from public.ai_runs r
      where r.finished_at is not null and coalesce(r.error, '') not like 'interrupted:%'
      order by r.finished_at desc limit 1),
    'suggest', (select jsonb_build_object('finished_at', r.finished_at, 'ok', r.ok,
        'succeeded_at', (select max(g.finished_at) from public.quran_suggestion_runs g where g.ok))
      from public.quran_suggestion_runs r
      order by r.finished_at desc limit 1),
    'dump', (select jsonb_build_object('finished_at', b.finished_at, 'bytes', b.bytes)
      from public.backup_runs b
      order by b.finished_at desc limit 1),
    'offsite', jsonb_build_object('copied_at', (select max(b.copied_at) from public.backup_runs b)),
    'days', jsonb_build_object(
      'today', (select d from today),
      'first_unready', (select min(s.date) from span s where s.state <> 'ready'),
      'week', (select jsonb_agg(jsonb_build_object('date', s.date, 'state', s.state) order by s.date)
        from span s where s.date <= (select d from today) + 6),
      'last_ready', (select max(q.date) from public.quran_days q
        where q.study is not null and jsonb_array_length(q.cards) >= 6)))
$$;

-- ---------------------------------------------------------------------------------------------
-- A writer's dollars, reserved at the claim

alter table public.writer_jobs
  add column reserved_usd numeric(10, 4) not null default 0 check (reserved_usd >= 0);
comment on column public.writer_jobs.reserved_usd is 'The most a running job may cost, held against its writer''s daily dollars from the claim until the finish settles it as cost_usd. Zero once the job is not running.';

drop function public.claim_writer_job(text[], text[], integer);

/**
 * The service claims the oldest job it may run, requests first: of a writer in `p_bounds`, which
 * maps each writer it may run to the most one of its jobs may cost, and a scheduled one only of a
 * writer also in `p_scheduled`. A job is claimed only where its bound fits its writer's daily
 * dollars beside what the writer's jobs begun this UTC day have spent or hold, and the bound is
 * held on the job (`reserved_usd`) until it finishes. One claim runs at a time, so two instances
 * never both count the same dollars. A job running past `p_stale_minutes` was left by an instance
 * that stopped: it is failed first, and what it held released.
 */
create function public.claim_writer_job(p_bounds jsonb, p_scheduled text[], p_stale_minutes integer default 30)
returns public.writer_jobs
language plpgsql security definer set search_path = '' as $$
declare
  job public.writer_jobs;
  day_start constant timestamptz := date_trunc('day', now(), 'UTC');
begin
  if p_bounds is null or jsonb_typeof(p_bounds) <> 'object'
    or exists (select 1 from jsonb_each(p_bounds) b where jsonb_typeof(b.value) <> 'number' or (b.value #>> '{}')::numeric < 0) then
    raise exception 'each writer''s bound is a number of dollars' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('claim_writer_job'));
  update public.writer_jobs set status = 'failed', finished_at = now(), reserved_usd = 0,
      detail = left('Interrupted: the service stopped while it ran.' || case when detail = '' then '' else ' ' || detail end, 8000)
    where status = 'running' and started_at < now() - make_interval(mins => greatest(p_stale_minutes, 1));
  select j.* into job from public.writer_jobs j
    where j.status = 'queued' and p_bounds ? j.writer
      and (j.reason = 'request' or j.writer = any (coalesce(p_scheduled, '{}')))
      and (select coalesce(sum(s.cost_usd + s.reserved_usd), 0) from public.writer_jobs s
          where s.writer = j.writer and s.started_at >= day_start)
        + (p_bounds->>j.writer)::numeric
        <= coalesce((select w.daily_dollars from public.writer_settings w where w.writer = j.writer), 3)
    order by (j.reason = 'request') desc, j.created_at
    for update skip locked limit 1;
  if job.id is null then return null; end if;
  update public.writer_jobs set status = 'running', started_at = now(), detail = '',
      reserved_usd = (p_bounds->>job.writer)::numeric
    where id = job.id returning * into job;
  return job;
end $$;

/**
 * The service finishes a job it claimed: `done` or `failed`, what came of it, and what it spent,
 * which settles what the claim held. Answers false for a job no longer running (failed as left
 * running while it ran), whose outcome stays; what it spent is kept on it all the same.
 */
create function public.finish_writer_job(p_id uuid, p_status text, p_detail text, p_cost numeric)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  spent constant numeric := round(greatest(coalesce(p_cost, 0), 0), 4);
begin
  if p_status is null or p_status not in ('done', 'failed') then
    raise exception 'a job finishes done or failed' using errcode = '22023';
  end if;
  update public.writer_jobs set status = p_status, detail = left(coalesce(p_detail, ''), 8000),
      cost_usd = spent, reserved_usd = 0, finished_at = now()
    where id = p_id and status = 'running';
  if found then return true; end if;
  update public.writer_jobs set cost_usd = spent where id = p_id and status = 'failed';
  return false;
end $$;

revoke all on function public.claim_writer_job(jsonb, text[], integer),
  public.finish_writer_job(uuid, text, text, numeric)
  from public, anon, authenticated;
grant execute on function public.claim_writer_job(jsonb, text[], integer),
  public.finish_writer_job(uuid, text, text, numeric)
  to service_role;
