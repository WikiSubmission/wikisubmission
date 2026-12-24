-- A picture's or a clip's shape, and a small still of it, so a page holds its place and shows
-- something before the file itself arrives. The still is kept beside its file in Storage, named for
-- it, and is read by whoever may read the file. A file without a width has not been looked at yet.
alter table public.studio_assets
  add column width integer,
  add column height integer,
  add column still boolean not null default false,
  add constraint studio_assets_shape_check check (
    (width is null and height is null and not still)
    or (width between 1 and 65535 and height between 1 and 65535 and width is not null and height is not null));
grant select (width, height, still) on public.studio_assets to anon;

-- Looking at a file changes nothing said of it, so it is no newer for it, and a page open on it can
-- still save.
drop trigger studio_assets_touch on public.studio_assets;
create trigger studio_assets_touch before update on public.studio_assets for each row
  when ((old.width, old.height, old.still) is not distinct from (new.width, new.height, new.still))
  execute function public.touch_updated_at();

create function public.show_studio_asset(p_id uuid, p_width integer, p_height integer, p_still boolean)
  returns void language plpgsql security definer set search_path to '' as $$
declare
  kept boolean;
begin
  if not public.studio_edits(p_id) then raise insufficient_privilege; end if;
  if p_still then
    execute 'select exists (select from storage.objects where bucket_id = ''studio'' and name = $1)'
      into kept using p_id::text || '/still';
    if not kept then raise exception 'Still missing' using errcode = 'P0002'; end if;
  end if;
  update public.studio_assets set width = p_width, height = p_height, still = p_still where id = p_id;
end $$;
revoke all on function public.show_studio_asset(uuid, integer, integer, boolean) from public, anon, authenticated;
grant execute on function public.show_studio_asset(uuid, integer, integer, boolean) to authenticated;

create or replace function public.remove_studio_asset(p_id uuid)
  returns void language plpgsql security definer set search_path to '' as $$
declare
  kept boolean := false;
begin
  if not public.studio_edits(p_id) then raise insufficient_privilege; end if;
  if exists (select from public.studio_assets where id = p_id and state = 'review') then
    raise exception 'It is live' using errcode = '55000';
  end if;
  -- The record is what a file and its still are found by, so it stays until both are gone.
  if to_regclass('storage.objects') is not null then
    execute 'select exists (select from storage.objects where bucket_id = ''studio'' and name in ($1, $1 || ''/still''))'
      into kept using p_id::text;
  end if;
  if kept then raise exception 'Its file is still kept' using errcode = '23503'; end if;
  delete from public.studio_assets where id = p_id;
end $$;

do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  alter policy "Guests read live Studio files" on storage.objects
    using (bucket_id = 'studio' and exists (select from public.studio_assets a
      where a.id::text = split_part(objects.name, '/', 1) and a.state = 'review'));
  alter policy "Editors remove Studio files" on storage.objects
    using (bucket_id = 'studio' and (select public.can_contribute('studio'))
      and exists (select from public.studio_assets a
      where a.id::text = split_part(objects.name, '/', 1) and a.state <> 'review' and public.studio_edits(a.id)));
  create policy "Editors add a Studio file's still" on storage.objects for insert to authenticated
    with check (bucket_id = 'studio' and (select public.can_contribute('studio'))
      and exists (select from public.studio_assets a
      where a.id::text || '/still' = objects.name and a.mime is not null and public.studio_edits(a.id)));
end $$;
