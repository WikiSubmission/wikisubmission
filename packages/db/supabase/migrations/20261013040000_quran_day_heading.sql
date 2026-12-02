-- A day's reminder has its own title, written with it, so its notification reads as a title over a
-- message. A day written before has none and is titled by its theme.

alter table public.quran_days
  add column heading text
    check (length(btrim(heading)) between 3 and 50 and heading !~ '[[:cntrl:]]');
comment on column public.quran_days.heading is 'The reminder''s own title, written with it. Null for a day written before; its notification is titled by the theme.';

drop function public.save_quran_day(date, text, text, text);

/** A developer replaces a day that has not yet gone out: today or later, by UTC. */
create function public.save_quran_day(day date, theme text, verse text, heading text, reminder text) returns void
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
  insert into public.quran_days as d (date, theme, verse_id, heading, reminder, model, prompt_version, edited_at)
  values (day, btrim(theme), verse, nullif(btrim(heading), ''), btrim(reminder), 'developer', 'edited', now())
  on conflict on constraint quran_days_pkey do update set
    theme = excluded.theme, verse_id = excluded.verse_id, heading = excluded.heading,
    reminder = excluded.reminder, edited_at = now();
end;
$$;
comment on function public.save_quran_day(date, text, text, text, text) is 'A developer replaces a day''s theme, verse, reminder title and reminder before it goes out.';
revoke all on function public.save_quran_day(date, text, text, text, text) from public, anon, authenticated;
grant execute on function public.save_quran_day(date, text, text, text, text) to authenticated, service_role;
