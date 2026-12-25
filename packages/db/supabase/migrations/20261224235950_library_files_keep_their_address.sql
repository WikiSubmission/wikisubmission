-- A kept file's address is its row's id (/library/file/<id>/<name>), and an address once shared
-- goes on working. Swapping a PDF for a newer one meant removing one source and adding another, a
-- new row with a new id, so every link to the old one answered nothing.

-- A newer file in a source's place: the row, and so the address, stays. The file is of the same
-- type, since the address names its extension.
create function public.replace_library_resource(p_work uuid, p_revision integer, p_resource uuid, p_data jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  media text;
begin
  if not public.can_contribute('library') then raise exception 'only a contributor may change the Library'; end if;
  select r.media_type into media from public.library_resources r
    where r.id = p_resource and r.work_id = p_work and r.storage_path is not null;
  if media is null then raise exception 'no such kept file'; end if;
  if p_data->>'media_type' is distinct from media then raise exception 'a file of the same type'; end if;
  if exists (
    select 1 from public.library_resources r
    where r.work_id = p_work and r.id <> p_resource and r.storage_path = p_data->>'storage_path'
  ) then
    raise exception 'already a source of this work';
  end if;
  perform public.library_touch(p_work, p_revision);
  update public.library_resources r
    set storage_path = p_data->>'storage_path', file_hash = p_data->>'file_hash',
      size_bytes = (p_data->>'size_bytes')::bigint, label = coalesce(p_data->>'label', r.label),
      extraction_error = null
    where r.id = p_resource;
end $$;
comment on function public.replace_library_resource(uuid, integer, uuid, jsonb) is
  'Puts a newer file of the same type in a kept source''s place, under the id its address is made of.';
revoke all on function public.replace_library_resource(uuid, integer, uuid, jsonb) from public, anon;
grant execute on function public.replace_library_resource(uuid, integer, uuid, jsonb) to authenticated;

-- Where the address of a file taken off a work leads now, read from the log of content's changes:
-- the work's one kept file of the same type, else the work alone (none is left, or several are and
-- nothing says which took its place). Nothing where the asker may not see the work.
create function public.library_file_moved(p_id uuid)
returns table (file uuid, slug text)
language sql stable security definer set search_path = '' as $$
  select
    (select (array_agg(r.id))[1] from public.library_resources r
      where r.work_id = w.id and r.storage_path is not null
        and r.media_type = gone.old_value->>'media_type'
      having count(*) = 1),
    w.slug
  from (
    select c.old_value from public.content_changes c
    where c.table_name = 'library_resources' and c.row_key = jsonb_build_object('id', p_id)
      and c.operation = 'delete' and c.old_value->>'storage_path' is not null
    order by c.id desc limit 1
  ) gone
  join public.library_works w on w.id = (gone.old_value->>'work_id')::uuid
  where public.library_work_visible(w.id) or public.has_role('contributor');
$$;
comment on function public.library_file_moved(uuid) is
  'Where the address of a removed Library file leads now: the file that took its place, or its work.';
revoke all on function public.library_file_moved(uuid) from public;
grant execute on function public.library_file_moved(uuid) to anon, authenticated;
