-- Starting editions of What's New for the app's two latest versions, as drafts: a first wording
-- of what each brought, to edit and publish on the dashboard. Each is added only where its
-- version has no edition yet, with its features, so the file loads twice without doubling a row
-- and never touches an edition someone has written. A feature's page is one the app has a screen
-- for (`Route(path:)`).
with wanted (id, version, title) as (values
  ('01a2f000-0000-7000-8000-000000000049'::uuid, '4.9', ''),
  ('01a2f000-0000-7000-8000-000000000048'::uuid, '4.8', '')
), added as (
  insert into public.whats_new_editions (id, platform, version, title)
  select w.id, 'ios', w.version, w.title from wanted w
  where not exists (
    select 1 from public.whats_new_editions e
    where e.platform = 'ios' and public.version_parts(e.version) = public.version_parts(w.version))
  on conflict (id) do nothing
  returning id
)
insert into public.whats_new_features (edition, position, title, body, symbol, href)
select f.edition, f.position, f.title, f.body, f.symbol, f.href
from (values
  ('01a2f000-0000-7000-8000-000000000049'::uuid, 1, 'Landscape', 'The app turns with your phone, upright or on either side.', 'iphone.landscape', null),
  ('01a2f000-0000-7000-8000-000000000048'::uuid, 1, 'Daily reading', 'A passage or a topic each day, with cards to go through and a short piece to learn from.', 'sun.max', '/quran/daily'),
  ('01a2f000-0000-7000-8000-000000000048'::uuid, 2, 'Verse of the day', 'A widget for your Home Screen, the verse set on its sura''s painting.', 'text.quote', null),
  ('01a2f000-0000-7000-8000-000000000048'::uuid, 3, 'Communities', 'Gatherings in the order they next meet, with how soon each one is, and one page for the places in an area.', 'person.3', '/communities'),
  ('01a2f000-0000-7000-8000-000000000048'::uuid, 4, 'Bookmarks on Search', 'Your newest bookmarks after Recent, a tap from where you left them.', 'bookmark', '/quran/bookmarks')
) as f (edition, position, title, body, symbol, href)
where f.edition in (select id from added);
