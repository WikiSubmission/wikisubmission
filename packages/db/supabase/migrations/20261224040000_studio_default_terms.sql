-- A new file starts on the terms Studio states for everything, so only one that differs is set.
-- The words are `DEFAULT_TERMS` in apps/web/lib/studio.
alter table public.studio_assets alter column terms set default 'Free to use with credit';
