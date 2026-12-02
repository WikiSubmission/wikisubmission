-- The day's words: one record a date, the same for everyone, written two days ahead by the nightly
-- worker (cron-suggest): a theme in a few words, the verse that carries it, and a reminder of a
-- few plain sentences. The overview is the verse's own note (quran_verse_notes), so a day names
-- only a verse that has one. Runtime data, as the shelves are: read by everyone, written by the
-- worker, and replaced by a developer before the day goes out.

create table public.quran_days (
  date date primary key,
  theme text not null check (length(btrim(theme)) between 3 and 40 and theme !~ '[[:cntrl:]]'),
  verse_id text not null references public.quran_verses (verse_id),
  reminder text not null
    check (length(btrim(reminder)) between 40 and 320 and reminder !~ '[[:cntrl:]]'),
  model text not null,
  prompt_version text not null,
  written_at timestamptz not null default now(),
  -- Set when a developer replaced what the worker wrote; the worker never writes over it.
  edited_at timestamptz
);
comment on table public.quran_days is 'The day''s words, one a date for everyone: a theme, the verse that carries it and a reminder. Written ahead by the nightly worker; a developer may replace a day before it goes out. Read by the notify worker and the Quran front page.';
create index quran_days_verse_id_idx on public.quran_days (verse_id);
alter table public.quran_days enable row level security;
revoke all on public.quran_days from anon, authenticated;
create policy "The day's words are public to read" on public.quran_days for select using (true);
grant select on public.quran_days to anon, authenticated;
grant all on public.quran_days to service_role;

/** A developer replaces a day that has not yet gone out: today or later, by UTC. */
create function public.save_quran_day(day date, theme text, verse text, reminder text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then
    raise exception 'only a developer replaces a day' using errcode = '42501';
  end if;
  if day < (now() at time zone 'utc')::date then
    raise exception 'a day that has gone out stays as it went' using errcode = '22023';
  end if;
  if not exists (select 1 from public.quran_verse_notes n where n.verse_id = verse) then
    raise exception 'the verse has no note to give as its overview' using errcode = '22023';
  end if;
  insert into public.quran_days as d (date, theme, verse_id, reminder, model, prompt_version, edited_at)
  values (day, btrim(theme), verse, btrim(reminder), 'developer', 'edited', now())
  on conflict on constraint quran_days_pkey do update set
    theme = excluded.theme, verse_id = excluded.verse_id, reminder = excluded.reminder,
    edited_at = now();
end;
$$;
comment on function public.save_quran_day(date, text, text, text) is 'A developer replaces a day''s theme, verse and reminder before it goes out.';
revoke all on function public.save_quran_day(date, text, text, text) from public, anon, authenticated;
grant execute on function public.save_quran_day(date, text, text, text) to authenticated, service_role;
