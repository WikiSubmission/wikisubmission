-- Writing a recitation, music or Library file asks the grant, as the functions that save their rows
-- have since the grants arrived: a contributor who keeps only an area's communities could still
-- replace or remove a published recitation or track from the browser, and add Library files.
-- Reading stays with the role, since the dashboard lists files before anyone is granted.
do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'Storage is not running here; its write policies are left out.';
    return;
  end if;

  drop policy if exists "Contributors add recitation files" on storage.objects;
  drop policy if exists "Contributors replace recitation files" on storage.objects;
  drop policy if exists "Contributors remove recitation files" on storage.objects;
  create policy "Contributors add recitation files" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'quran-audio' and (select public.can_contribute('quran-recitations')));
  create policy "Contributors replace recitation files" on storage.objects
    for update to authenticated
    using (bucket_id = 'quran-audio' and (select public.can_contribute('quran-recitations')))
    with check (bucket_id = 'quran-audio' and (select public.can_contribute('quran-recitations')));
  create policy "Contributors remove recitation files" on storage.objects
    for delete to authenticated
    using (bucket_id = 'quran-audio' and (select public.can_contribute('quran-recitations')));

  drop policy if exists "Contributors add music files" on storage.objects;
  drop policy if exists "Contributors replace music files" on storage.objects;
  drop policy if exists "Contributors remove music files" on storage.objects;
  create policy "Contributors add music files" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'music' and (select public.can_contribute('music')));
  create policy "Contributors replace music files" on storage.objects
    for update to authenticated
    using (bucket_id = 'music' and (select public.can_contribute('music')))
    with check (bucket_id = 'music' and (select public.can_contribute('music')));
  create policy "Contributors remove music files" on storage.objects
    for delete to authenticated
    using (bucket_id = 'music' and (select public.can_contribute('music')));

  drop policy if exists "Contributors add library files" on storage.objects;
  create policy "Contributors add library files" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'library' and (select public.can_contribute('library')));
end
$$;
