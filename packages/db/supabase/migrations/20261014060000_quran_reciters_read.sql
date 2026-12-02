-- The published recitations, readable by everyone. One policy asked `published or has_role(...)`,
-- and a guest may not call has_role, so the whole read was refused and the reader offered nothing
-- to play. A guest's policy now asks only `published`; a contributor's reads every recitation.
drop policy if exists "Published recitations are public to read" on public.quran_reciters;

create policy "Published recitations are public to read" on public.quran_reciters
  for select to anon, authenticated
  using (published);

create policy "Contributors read every recitation" on public.quran_reciters
  for select to authenticated
  using ((select public.has_role('contributor')));
