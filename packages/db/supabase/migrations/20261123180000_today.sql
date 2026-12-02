-- Today: one day for everyone, and a private log of the day's prayers.
--
-- The day's words (quran_days) and the daily challenge each had a theme of their own. They become
-- one: a day is a journey passage (weekdays walk the Quran in order) or a topic (Fridays and
-- weekends), with its title as the theme, a cover, its passage, a study (an overview, key verses
-- quoted, what to notice, people and places), the verse and reminder the Daily verse sends, and
-- the day's rounds. Days are content now, written well ahead by `pnpm db ai:write today` and
-- loaded with prod:run, logged in content_changes; the nightly worker no longer writes them.
--
-- A day's challenge is its own rounds (`round_ids`, five in the order played, then spares an
-- admin swaps in), so challenge_days goes and a try names its day here. A day closes when it does
-- for every calendar (challenge_day_open): a past day is replayed through challenge_try and counts
-- for nothing.
--
-- Prayers are kept for the person alone: which of the five they marked on each day of their own
-- calendar. Never scored, never on a board, never read by anyone else; a guest keeps them on the
-- device.

/** Whether a day's study holds what the Today page shows, so the apps never meet a malformed one. */
create function public.day_study_ok(s jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  e jsonb;
begin
  if s is null or jsonb_typeof(s) <> 'object' then return false; end if;
  if jsonb_typeof(s->'lede') <> 'string' or length(btrim(s->>'lede')) not between 40 and 900 then return false; end if;
  if jsonb_typeof(s->'verses') <> 'array' or jsonb_array_length(s->'verses') not between 1 and 6 then return false; end if;
  for e in select x from jsonb_array_elements(s->'verses') x loop
    if not public.challenge_key_ok(e->'key') or jsonb_typeof(e->'text') <> 'string'
      or length(btrim(e->>'text')) not between 1 and 600 then
      return false;
    end if;
  end loop;
  if jsonb_typeof(s->'notice') <> 'array' or jsonb_array_length(s->'notice') not between 1 and 6 then return false; end if;
  if exists (select 1 from jsonb_array_elements(s->'notice') x
    where jsonb_typeof(x) <> 'string' or length(btrim(x #>> '{}')) not between 1 and 300) then
    return false;
  end if;
  if s ? 'people' then
    if jsonb_typeof(s->'people') <> 'array' or jsonb_array_length(s->'people') > 12 then return false; end if;
    for e in select x from jsonb_array_elements(s->'people') x loop
      if jsonb_typeof(e->'name') <> 'string' or length(btrim(e->>'name')) not between 1 and 40
        or (e ? 'note' and (jsonb_typeof(e->'note') <> 'string' or length(e->>'note') > 60)) then
        return false;
      end if;
    end loop;
  end if;
  return true;
end $$;

alter table public.quran_days
  add column kind text not null default 'topic' check (kind in ('journey', 'topic')),
  add column cover_chapter smallint references public.quran_chapters (chapter_number),
  add column passage_from text references public.quran_verses (verse_id),
  add column passage_to text references public.quran_verses (verse_id),
  add column study jsonb check (study is null or public.day_study_ok(study)),
  add column round_ids uuid[] not null default '{}' check (cardinality(round_ids) <= 12),
  add constraint quran_days_passage check ((passage_from is null) = (passage_to is null));
comment on table public.quran_days is 'The day, one a date for everyone: its title (theme), kind (a journey passage or a topic), cover, passage, study, the verse and reminder the Daily verse sends, and its rounds. Content, written ahead and logged in content_changes; read by the Today page, the notify worker and the Quran front page.';
comment on column public.quran_days.kind is 'journey: a passage of the Quran in order, on weekdays. topic: a subject across the Quran, on Fridays and weekends.';
comment on column public.quran_days.cover_chapter is 'The sura whose painted cover stands for the day.';
comment on column public.quran_days.passage_from is 'The passage the day reads, first verse to last; both null for a topic without one.';
comment on column public.quran_days.study is 'What the Study view shows: lede (an overview), verses ({key, text} quoted), notice (what to notice), people ({name, note}).';
comment on column public.quran_days.round_ids is 'The day''s challenge rounds: the first five in the order played, then spares an admin swaps in.';
create index quran_days_round_ids on public.quran_days using gin (round_ids);
create index quran_days_cover_chapter on public.quran_days (cover_chapter);
create index quran_days_passage_from on public.quran_days (passage_from);
create index quran_days_passage_to on public.quran_days (passage_to);
create trigger quran_days_record_changes after insert or delete or update on public.quran_days
  for each row execute function public.record_content_change();
create trigger quran_days_refuse_truncate before truncate on public.quran_days
  for each statement execute function public.refuse_content_truncate();
grant select on public.quran_days to drift_reader;

-- A try names its day here; the days drawn before go with the table that kept them.
alter table public.challenge_attempts drop constraint challenge_attempts_day_fkey;
drop function public.challenge_open_days(), public.challenge_pick(date, integer, uuid[], text),
  public.challenge_place_kinds(date, integer);
drop table public.challenge_days;
delete from public.challenge_attempts a where not exists (select 1 from public.quran_days d where d.date = a.day);
alter table public.challenge_attempts add constraint challenge_attempts_day_fkey
  foreign key (day) references public.quran_days (date);

/**
 * A day's five rounds, in the order played, the live ones of its own: null when the day has fewer
 * than five, or when it is not open and no try was ever begun on it (a day long past is replayed
 * through challenge_try instead).
 */
create or replace function public.challenge_draw(p_day date) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case when cardinality(d.round_ids) >= 5 then d.round_ids[1:5] end
  from public.quran_days d
  where d.date = p_day;
$$;

/** Whether a round's answers are not out yet: a day still open holds it among its five, or a try at one. */
create or replace function public.challenge_round_open(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.quran_days d
      where p_id = any (d.round_ids[1:5]) and public.challenge_day_open(d.date))
    or exists (
      select 1 from public.challenge_attempts a
      where p_id = any (a.round_ids) and public.challenge_day_open(a.day));
$$;

/**
 * An admin deals an open day again: every place when `p_round` is null, else the place that round
 * holds, each swapped with the first live spare of the same game the day keeps after its five.
 * Tries already begun keep what they were dealt. Answers the day's five as they now stand.
 */
create or replace function public.reshuffle_challenge_day(p_day date, p_round uuid default null) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  spare uuid;
  k text;
  at integer;
begin
  if not public.has_role('admin') then raise exception 'only an admin may deal a challenge again' using errcode = '42501'; end if;
  if not public.challenge_day_open(p_day) then raise exception 'not a day still open' using errcode = '22023'; end if;
  select round_ids into ids from public.quran_days where date = p_day;
  if ids is null or cardinality(ids) < 5 then raise exception 'no challenge that day' using errcode = '22023'; end if;
  if p_round is not null and not (p_round = any (ids[1:5])) then
    raise exception 'not a round of that day' using errcode = '22023';
  end if;
  for i in 1 .. 5 loop
    if p_round is not null and ids[i] <> p_round then continue; end if;
    select kind into k from public.challenge_rounds where id = ids[i];
    select s.id, s.n into spare, at
    from unnest(ids) with ordinality as s(id, n)
    join public.challenge_rounds q on q.id = s.id
    where s.n > 5 and q.kind = k and q.removed_at is null
    order by s.n limit 1;
    if spare is null then
      if p_round is not null then raise exception 'no spare round of that game that day' using errcode = '22023'; end if;
      continue;
    end if;
    -- The spare takes the place; the round it replaces goes to the end, behind the spares.
    ids := ids[1:i - 1] || spare || ids[i + 1:at - 1] || ids[at + 1:] || ids[i];
  end loop;
  update public.quran_days set round_ids = ids where date = p_day;
  return ids[1:5];
end $$;

/**
 * An admin removes a round found wrong: it is drawn no more, and a day still open that holds it
 * among its five is dealt a spare in its place where it has one. Tries and history keep it.
 */
create or replace function public.remove_challenge_round(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d date;
begin
  if not public.has_role('admin') then raise exception 'only an admin may remove a challenge' using errcode = '42501'; end if;
  update public.challenge_rounds set removed_at = now(), updated_at = now() where id = p_id and removed_at is null;
  if not found and not exists (select 1 from public.challenge_rounds where id = p_id) then
    raise exception 'no such round' using errcode = '22023';
  end if;
  for d in select qd.date from public.quran_days qd
      where p_id = any (qd.round_ids[1:5]) and public.challenge_day_open(qd.date) loop
    begin
      perform public.reshuffle_challenge_day(d, p_id);
    exception when invalid_parameter_value then
      -- No spare of that game: the day keeps the round until an admin edits the day.
      null;
    end;
  end loop;
end $$;

/** An admin's view of the days still open, oldest first: each day's five and its spares. */
create function public.challenge_open_days() returns table (day date, title text, round_ids uuid[])
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin may read the open days' using errcode = '42501';
  end if;
  return query
  select d.date, d.theme, d.round_ids
  from public.quran_days d
  where public.challenge_day_open(d.date)
  order by d.date;
end $$;

-- Prayers, kept for the person alone.
create table public.prayer_marks (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  prayer smallint not null check (prayer between 0 and 4),
  marked_at timestamptz not null default now(),
  primary key (user_id, day, prayer)
);
comment on table public.prayer_marks is 'The prayers a person marked, by the day of their own calendar: 0 dawn, 1 noon, 2 afternoon, 3 sunset, 4 night. Private: read and written by the person alone, through prayer_days and set_prayer; never scored or shown to anyone else. Deleted with the account.';
alter table public.prayer_marks enable row level security;
revoke all on public.prayer_marks from anon, authenticated;
grant all on public.prayer_marks to service_role;

/**
 * Marks or unmarks one of the signed-in person's prayers on a day of their own calendar, from a
 * week before today in UTC to tomorrow, so every calendar's today and a forgotten mark fit.
 */
create function public.set_prayer(p_day date, p_prayer integer, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in to keep prayers' using errcode = '42501'; end if;
  if p_prayer is null or p_prayer not between 0 and 4 then raise exception 'no such prayer' using errcode = '22023'; end if;
  if p_day is null or p_day not between (now() at time zone 'utc')::date - 7 and (now() at time zone 'utc')::date + 1 then
    raise exception 'a day more than a week past' using errcode = '22023';
  end if;
  if p_done then
    insert into public.prayer_marks (user_id, day, prayer) values (auth.uid(), p_day, p_prayer::smallint)
      on conflict do nothing;
  else
    delete from public.prayer_marks where user_id = auth.uid() and day = p_day and prayer = p_prayer;
  end if;
end $$;

/** The signed-in person's prayers from one day to another (at most a year), as each day's marked five. */
create function public.prayer_days(p_from date, p_to date)
returns table (day date, prayers smallint[])
language sql stable security definer set search_path = '' as $$
  select m.day, array_agg(m.prayer order by m.prayer)
  from public.prayer_marks m
  where m.user_id = auth.uid() and m.day between p_from and least(p_to, p_from + 366)
  group by m.day
  order by m.day;
$$;

-- Prayer marks are the person's own: an export carries them, and deleting the account takes them
-- with the cascade above.

revoke all on function public.day_study_ok(jsonb), public.challenge_open_days(), public.set_prayer(date, integer, boolean),
  public.prayer_days(date, date)
  from public, anon, authenticated;
grant execute on function public.day_study_ok(jsonb) to authenticated, service_role;
grant execute on function public.challenge_open_days(), public.set_prayer(date, integer, boolean),
  public.prayer_days(date, date)
  to authenticated, service_role;
