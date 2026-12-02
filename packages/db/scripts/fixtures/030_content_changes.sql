-- The change log describes edits to the content the snapshot just replaced: the prompt rewrites
-- that replaying the migrations logs, and any edit made here before this load. None of it is
-- about these rows, so the log starts over, with a few synthetic edits for the Content changes
-- page to show.
truncate public.content_changes restart identity;

insert into public.content_changes (table_name, row_key, operation, column_name, old_value, new_value, actor_role, changed_at)
values
  ('quran_footnotes', '{"verse_id": "1:1"}', 'update', 'english', '"Fixture: a footnote as it was."', '"Fixture: a footnote as corrected."', 'postgres', timestamptz '2026-09-01 12:00:00+00'),
  ('ai_sources', '{"id": "qurantalk"}', 'update', 'enabled', 'true', 'false', 'authenticated', timestamptz '2026-09-02 12:00:00+00'),
  ('graphics_prompts', '{"id": "house"}', 'update', 'body', '"Fixture: the house prompt as it was."', '"Fixture: the house prompt as rewritten."', 'authenticated', timestamptz '2026-09-03 12:00:00+00');
