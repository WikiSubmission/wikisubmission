-- Replacing a thumbnail must never grant a writer the ability to replace the original.
do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  create policy "Editors replace a Studio video thumbnail" on storage.objects
    for update to authenticated
    using (bucket_id = 'studio' and (select public.can_contribute('studio'))
      and exists (select from public.studio_assets a
        where a.id::text || '/still' = objects.name and a.mime like 'video/%'
          and public.studio_edits(a.id)))
    with check (bucket_id = 'studio' and (select public.can_contribute('studio'))
      and exists (select from public.studio_assets a
        where a.id::text || '/still' = objects.name and a.mime like 'video/%'
          and public.studio_edits(a.id)));
end $$;
