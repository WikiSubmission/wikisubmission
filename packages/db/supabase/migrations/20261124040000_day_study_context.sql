-- A day's study gains a context and readings to go on to, both optional, so a study written
-- before them still holds.
--
-- `context` is one paragraph that places the passage before the study teaches it: where it sits
-- in its sura, what came just before, who speaks and to whom. `further` is up to three readings
-- elsewhere in the Quran, each a range of one sura of at most forty verses with a short line on
-- why to read it, drawn as cards under the study. The writer checks each verse exists and drops a
-- reading that fails; the table holds the shape. A study with no paragraphs passed the old check,
-- since a missing array read as null rather than false; it no longer does. Every study in
-- production is the prose shape (20261123230000_groups_named_and_study_prose.sql), so the check is
-- added again without meeting one it refuses.

/** Whether a reading is one sura's verses in order, from `from` to `to`, at most forty of them. */
create function public.day_reading_ok(r jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  a text[];
  b text[];
begin
  if r is null or jsonb_typeof(r) <> 'object'
    or not public.challenge_key_ok(r->'from') or not public.challenge_key_ok(r->'to')
    or coalesce(jsonb_typeof(r->'why'), '') <> 'string' or length(btrim(r->>'why')) not between 1 and 200 then
    return false;
  end if;
  a := string_to_array(r->>'from', ':');
  b := string_to_array(r->>'to', ':');
  return a[1] = b[1] and a[1]::integer between 1 and 114 and a[2]::integer >= 1
    and b[2]::integer between a[2]::integer and a[2]::integer + 39;
end $$;

/**
 * Whether a day's study is a short piece to read: an optional paragraph of context, two to six
 * paragraphs, up to three verses quoted, and up to three readings to go on to.
 */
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
    if not public.challenge_key_ok(e->'key') or coalesce(jsonb_typeof(e->'text'), '') <> 'string'
      or length(btrim(e->>'text')) not between 1 and 600
      or (e ? 'after' and not public.challenge_index_ok(e->'after', 0, 5)) then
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

alter table public.quran_days drop constraint quran_days_study_check;
alter table public.quran_days add constraint quran_days_study_check check (study is null or public.day_study_ok(study));
comment on column public.quran_days.study is 'What the Learn sheet shows: context (optional, one paragraph placing the passage), paragraphs (two to six, prose), quotes ({key, text, after}: up to three verses, each set after the paragraph at index after, else at the end) and further (optional, up to three readings {from, to, why}, one sura each, at most forty verses).';

revoke all on function public.day_reading_ok(jsonb) from public, anon, authenticated;
grant execute on function public.day_reading_ok(jsonb) to authenticated, service_role;
