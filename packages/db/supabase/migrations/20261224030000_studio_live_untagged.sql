-- A file goes live on its name and its sentence. Its description and what it is filed under help it
-- be found, and are added when there is something to add.
alter table public.studio_assets
  drop constraint studio_review,
  add constraint studio_review check (state <> 'review' or (
    mime is not null and btrim(credit) <> '' and (medium = 'community' or (
      btrim(kind) <> '' and btrim(source) <> '' and origin <> '' and rights <> 'pending'
      and btrim(terms) <> ''))));
