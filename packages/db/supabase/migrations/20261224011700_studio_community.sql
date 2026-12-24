-- What the community shares that no other medium fits, or that says little of itself. It goes live
-- with its file, its title and whom to credit; every other medium still answers for all it did.
alter table public.studio_assets
  drop constraint studio_assets_medium_check,
  add constraint studio_assets_medium_check check
    (medium in ('footage','photo','graphic','music','sound','template','community')),
  drop constraint studio_review,
  add constraint studio_review check (state <> 'review' or (
    mime is not null and btrim(credit) <> '' and (medium = 'community' or (
      btrim(kind) <> '' and btrim(description) <> '' and btrim(source) <> ''
      and origin <> '' and rights <> 'pending' and btrim(terms) <> ''
      and btrim(array_to_string(subjects, '')) <> ''))));
