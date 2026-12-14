-- A guest's bookmark joins the account's without taking anything away. A sign-in sent each guest
-- bookmark through set_bookmark, which replaced the account's note on the same verse with the
-- guest's, so a note written on another device was lost to one written on a shared browser. A
-- guest's bookmark now goes through import_bookmark: one the account lacks is added as it was
-- kept; on one both hold, a different guest note is kept beneath the account's, never in its
-- place, the tags are joined (up to the ten a bookmark keeps, the account's first), and the earlier
-- of the two dates stands. set_bookmark stays as it was for the 4.0 app and for edits.

create function public.import_bookmark(p_kind text, p_ref text, p_note text default null,
  p_created_at timestamptz default null, p_tags text[] default null)
  returns text
  language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  guest_note constant text := btrim(coalesce(p_note, ''));
  guest_tags constant text[] := public.bookmark_tags(coalesce(p_tags, '{}'));
  kept constant timestamptz := least(coalesce(p_created_at, now()), now());
  held public.bookmarks;
  merged_note text;
  merged_tags text[];
begin
  if me is null then raise exception 'Sign in to keep bookmarks.' using errcode = '42501'; end if;
  select * into held from public.bookmarks b where b.user_id = me and b.kind = p_kind and b.ref = p_ref for update;
  if held.user_id is null then
    perform public.set_bookmark(p_kind, p_ref, nullif(guest_note, ''), kept, guest_tags[1:10]);
    return 'added';
  end if;
  merged_note := case
    when guest_note = '' or guest_note = held.note or position(guest_note in held.note) > 0 then held.note
    when held.note = '' then guest_note
    else left(held.note || E'\n\n' || guest_note, 2000)
  end;
  merged_tags := (public.bookmark_tags(held.tags || guest_tags))[1:10];
  if merged_note = held.note and merged_tags = held.tags and kept >= held.created_at then return 'unchanged'; end if;
  update public.bookmarks b set note = merged_note, tags = merged_tags,
    created_at = least(b.created_at, kept), updated_at = now()
  where b.user_id = me and b.kind = p_kind and b.ref = p_ref;
  return 'merged';
end;
$$;
revoke all on function public.import_bookmark(text, text, text, timestamptz, text[]) from public, anon;
grant execute on function public.import_bookmark(text, text, text, timestamptz, text[]) to authenticated;
comment on function public.import_bookmark(text, text, text, timestamptz, text[]) is 'A guest''s bookmark joined to the account''s at a sign-in: added, or merged (a different note kept beneath, tags joined, the earlier date), never replacing; answers added, merged or unchanged.';
