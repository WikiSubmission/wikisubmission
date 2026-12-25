-- How a file was made is said where its editor wants to say it, and never asked for before it is live.
alter table public.studio_assets
  drop constraint studio_review,
  add constraint studio_review check (state <> 'review' or (
    mime is not null and btrim(credit) <> '' and (medium = 'community' or (
      btrim(kind) <> '' and btrim(source) <> '' and rights <> 'pending' and btrim(terms) <> ''))));
