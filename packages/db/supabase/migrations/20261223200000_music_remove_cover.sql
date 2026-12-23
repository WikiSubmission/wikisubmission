-- A cover drawn by mistake stayed among a track's covers with no way to take it out.

/** A cover drawn for a track and not worn, taken out for good; its file's place, for the caller to remove. */
create function public.remove_music_cover(p_cover uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  cover public.music_covers;
begin
  perform public.music_patch_check('{}', array[]::text[]);
  select * into cover from public.music_covers where id = p_cover for update;
  if not found then raise exception 'no such cover'; end if;
  if exists (select 1 from public.music_tracks where cover_path = cover.path) then
    raise exception 'the cover a track wears stays';
  end if;
  delete from public.music_covers where id = p_cover;
  return cover.path;
end $$;

revoke all on function public.remove_music_cover(uuid) from public, anon;
grant execute on function public.remove_music_cover(uuid) to authenticated, service_role;
