-- A live file is anyone's to see and save; a draft and what is put away stay with the team.
-- The state's stored word stays 'review', which the dashboard names Live.

-- Read as a guest, by every page that shows it. Who uploaded a file is an account, so that column
-- is left out, and a signed-in member has no wider reading of the table than before.
grant select (id, filename, bytes, mime, title, medium, kind, description, credit, source, archival,
  origin, rights, terms, subjects, themes, moods, uses, details, state, created_at, updated_at)
  on public.studio_assets to anon;
create policy "Guests browse live Studio files" on public.studio_assets for select to anon
  using (state = 'review');
create index studio_live on public.studio_assets (created_at desc, id) where state = 'review';

-- The bucket stays private, so putting a file away also closes it: the page signs what is live.
do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  create policy "Guests read live Studio files" on storage.objects for select to anon
    using (bucket_id = 'studio' and exists (
      select from public.studio_assets a where a.id::text = name and a.state = 'review'));
end $$;
