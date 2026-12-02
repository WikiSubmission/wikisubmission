-- Bookmarks: what a person keeps to come back to, on the site and in the app alike. Each is a kind
-- and a reference in the site's own address for the thing: a verse by its key ("2:255", which
-- joins quran_verses.verse_id), a sura by its number, an appendix by its number, a Library work by
-- its slug. A note may ride along. Private runtime data: only its owner reads it, and every write
-- goes through the functions below, so a phone's bookmarks can be merged up keeping their time.

create table public.bookmarks (
  id uuid primary key default public.uuid7(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('verse', 'chapter', 'appendix', 'work')),
  ref text not null,
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, ref),
  -- Each case tests the shape before it reads a number from it, so a malformed reference is a
  -- check violation rather than a failed cast.
  constraint bookmarks_ref_check check (
    case kind
      when 'verse' then
        case when ref ~ '^[1-9][0-9]{0,2}:[1-9][0-9]{0,2}$'
          then split_part(ref, ':', 1)::integer between 1 and 114 else false end
      when 'chapter' then
        case when ref ~ '^[1-9][0-9]{0,2}$' then ref::integer between 1 and 114 else false end
      when 'appendix' then ref ~ '^[1-9][0-9]{0,2}$'
      when 'work' then ref ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(ref) <= 200
      else false
    end
  )
);

create index bookmarks_user_created_idx on public.bookmarks (user_id, created_at desc);

comment on table public.bookmarks is
  'What each account keeps to come back to: a verse, a sura, an appendix or a Library work. Private runtime data: only its owner reads it, and it writes through set_bookmark and remove_bookmark.';
comment on column public.bookmarks.ref is
  'The thing in the site''s own terms: a verse key ("2:255"), a sura''s number, an appendix''s number, or a Library work''s slug.';

alter table public.bookmarks enable row level security;
create policy "Members read their own bookmarks" on public.bookmarks
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.bookmarks to authenticated;
grant all on public.bookmarks to service_role;

/*
 * Keeps a bookmark for the one signed in, or updates the one kept. A null note keeps the note
 * there is (none, on a new bookmark). `p_created_at` dates a new bookmark, so one kept on a phone
 * or in a browser before signing in keeps its time when it is merged up; a time ahead of now is
 * taken as now. An existing bookmark keeps its date.
 */
create function public.set_bookmark(
  p_kind text, p_ref text, p_note text default null, p_created_at timestamptz default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to keep bookmarks.' using errcode = '42501';
  end if;
  insert into public.bookmarks as b (user_id, kind, ref, note, created_at, updated_at)
    values (auth.uid(), p_kind, p_ref, coalesce(p_note, ''),
      least(coalesce(p_created_at, now()), now()), now())
    on conflict (user_id, kind, ref) do update set note = excluded.note, updated_at = now()
      where p_note is not null and b.note is distinct from p_note;
end;
$$;
comment on function public.set_bookmark(text, text, text, timestamptz) is
  'Keeps a bookmark for the signed-in person, or changes its note.';

create function public.remove_bookmark(p_kind text, p_ref text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to keep bookmarks.' using errcode = '42501';
  end if;
  delete from public.bookmarks where user_id = auth.uid() and kind = p_kind and ref = p_ref;
end;
$$;
comment on function public.remove_bookmark(text, text) is
  'Forgets one of the signed-in person''s bookmarks.';

revoke all on function public.set_bookmark(text, text, text, timestamptz) from public, anon;
revoke all on function public.remove_bookmark(text, text) from public, anon;
grant execute on function public.set_bookmark(text, text, text, timestamptz) to authenticated;
grant execute on function public.remove_bookmark(text, text) to authenticated;
