-- A day's length follows its weight: a short or slight passage plays three rounds, a long or rich
-- one up to seven. The writer decides the count from what the day reads (its verses, the subjects
-- they name, whether they tell a story), never from the model's answer, and keeps it here; the
-- first `rounds` of round_ids are played in that order and the rest are spares. A day written
-- before kept five, which the default gives it, so the days already written play as they did
-- until they are written again.

alter table public.quran_days
  add column rounds smallint not null default 5 check (rounds between 3 and 7);
comment on column public.quran_days.rounds is 'How many of round_ids are played, three to seven, by the weight of what the day reads; the rest are spares.';
comment on column public.quran_days.round_ids is 'The day''s challenge rounds: the first `rounds` in the order played, then spares an admin swaps in.';

/**
 * A day's rounds, in the order played, the live ones of its own: its first `rounds`, or null when
 * it holds fewer.
 */
create or replace function public.challenge_draw(p_day date) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case when cardinality(d.round_ids) >= d.rounds then d.round_ids[1:d.rounds] end
  from public.quran_days d
  where d.date = p_day;
$$;

/** Whether a round's answers are not out yet: a day still open plays it, or a try at one holds it. */
create or replace function public.challenge_round_open(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.quran_days d
      where p_id = any (d.round_ids[1:d.rounds]) and public.challenge_day_open(d.date))
    or exists (
      select 1 from public.challenge_attempts a
      where p_id = any (a.round_ids) and public.challenge_day_open(a.day));
$$;

/**
 * An admin deals an open day again: every place when `p_round` is null, else the place that round
 * holds, each swapped with the first live spare of the same game the day keeps after the rounds
 * it plays. Tries already begun keep what they were dealt. Answers the rounds as they now stand.
 */
create or replace function public.reshuffle_challenge_day(p_day date, p_round uuid default null) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  plays integer;
  spare uuid;
  k text;
  at integer;
begin
  if not public.has_role('admin') then raise exception 'only an admin may deal a challenge again' using errcode = '42501'; end if;
  if not public.challenge_day_open(p_day) then raise exception 'not a day still open' using errcode = '22023'; end if;
  select round_ids, rounds into ids, plays from public.quran_days where date = p_day;
  if ids is null or cardinality(ids) < plays then raise exception 'no challenge that day' using errcode = '22023'; end if;
  if p_round is not null and not (p_round = any (ids[1:plays])) then
    raise exception 'not a round of that day' using errcode = '22023';
  end if;
  for i in 1 .. plays loop
    if p_round is not null and ids[i] <> p_round then continue; end if;
    select kind into k from public.challenge_rounds where id = ids[i];
    select s.id, s.n into spare, at
    from unnest(ids) with ordinality as s(id, n)
    join public.challenge_rounds q on q.id = s.id
    where s.n > plays and q.kind = k and q.removed_at is null
    order by s.n limit 1;
    if spare is null then
      if p_round is not null then raise exception 'no spare round of that game that day' using errcode = '22023'; end if;
      continue;
    end if;
    -- The spare takes the place; the round it replaces goes to the end, behind the spares.
    ids := ids[1:i - 1] || spare || ids[i + 1:at - 1] || ids[at + 1:] || ids[i];
  end loop;
  update public.quran_days set round_ids = ids where date = p_day;
  return ids[1:plays];
end $$;

/**
 * An admin removes a round found wrong: it is drawn no more, and a day still open that plays it is
 * dealt a spare in its place where it has one. Tries and history keep it.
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
      where p_id = any (qd.round_ids[1:qd.rounds]) and public.challenge_day_open(qd.date) loop
    begin
      perform public.reshuffle_challenge_day(d, p_id);
    exception when invalid_parameter_value then
      -- No spare of that game: the day keeps the round until an admin edits the day.
      null;
    end;
  end loop;
end $$;

-- The open days answer how many rounds each plays, so the dashboard parts them from the spares.
drop function public.challenge_open_days();
/** An admin's view of the days still open, oldest first: each day's rounds, how many it plays, and its spares. */
create function public.challenge_open_days() returns table (day date, title text, rounds smallint, round_ids uuid[])
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin may read the open days' using errcode = '42501';
  end if;
  return query
  select d.date, d.theme, d.rounds, d.round_ids
  from public.quran_days d
  where public.challenge_day_open(d.date)
  order by d.date;
end $$;
revoke all on function public.challenge_open_days() from public, anon, authenticated;
grant execute on function public.challenge_open_days() to authenticated, service_role;

/**
 * The ai service writes a day of Today in one transaction: its rounds, kept by signature, then the
 * day naming them in the order given and how many of them it plays (five where it names none). A
 * day a person edited is kept unless `p_force`, which writes over it and clears the edit.
 */
create or replace function public.write_quran_day(p_day jsonb, p_rounds jsonb, p_model text, p_prompt_version text, p_force boolean default false)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  d date := (p_day->>'date')::date;
  edited timestamptz;
  ids uuid[];
begin
  perform set_config('ws.actor', 'ai writer today', true);
  select q.edited_at into edited from public.quran_days q where q.date = d for update;
  if edited is not null and not p_force then return 'kept'; end if;
  insert into public.challenge_rounds (kind, body, explanation, evidence, model)
    select x->>'kind', x->'body', coalesce(x->>'explanation', ''),
      array(select jsonb_array_elements_text(coalesce(x->'evidence', '[]'::jsonb))), p_model
    from jsonb_array_elements(coalesce(p_rounds, '[]'::jsonb)) as x
  on conflict do nothing;
  ids := array(
    select f.id from (
      select r.id, min(v.n) as n
      from jsonb_array_elements(coalesce(p_rounds, '[]'::jsonb)) with ordinality as v (x, n)
      join public.challenge_rounds r on r.kind = v.x->>'kind'
        and public.challenge_signature(r.kind, r.body) = public.challenge_signature(v.x->>'kind', v.x->'body')
      where r.removed_at is null
      group by r.id
    ) f order by f.n);
  insert into public.quran_days as q (date, kind, theme, cover_chapter, passage_from, passage_to, study,
      verse_id, heading, reminder, round_ids, rounds, model, prompt_version, written_at, edited_at)
    values (d, p_day->>'kind', p_day->>'theme', (p_day->>'cover_chapter')::smallint,
      p_day->>'passage_from', p_day->>'passage_to', p_day->'study', p_day->>'verse_id',
      p_day->>'heading', p_day->>'reminder', ids, coalesce((p_day->>'rounds')::smallint, 5),
      p_model, p_prompt_version, now(), null)
  on conflict (date) do update set kind = excluded.kind, theme = excluded.theme,
    cover_chapter = excluded.cover_chapter, passage_from = excluded.passage_from,
    passage_to = excluded.passage_to, study = excluded.study, verse_id = excluded.verse_id,
    heading = excluded.heading, reminder = excluded.reminder, round_ids = excluded.round_ids,
    rounds = excluded.rounds, model = excluded.model, prompt_version = excluded.prompt_version,
    written_at = now(), edited_at = null;
  return 'written';
end $$;
