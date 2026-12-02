-- The old website's accounts, written as rows of public.legacy_accounts. Run once, read-only,
-- against ws-backend's own database, then load what it writes into production:
--
--   psql "<ws-backend's database URL>" -X -At -v ON_ERROR_STOP=1 \
--     -f packages/db/scripts/legacy/ws-backend-export.sql > /tmp/legacy-accounts.sql
--   pnpm db prod:run /tmp/legacy-accounts.sql
--
-- The output holds people's email and notes: keep it out of the repository and delete it once
-- loaded. Loading it again is safe: a row not yet claimed is replaced, a claimed one left alone.
--
-- What comes across, Quran only (the Bible's go): each verse in a bookmark category, tagged with
-- the category's name; each note, as its verse's note with its tags; each verse in one of their
-- own collections, tagged with the collection's name, with its note; and the cover-to-cover
-- place, as a plain bookmark. A verse in several of these is one bookmark, its note the note's
-- (else the first collection's), its tags all of theirs; the claim merges them
-- (public.claim_legacy_accounts). Colors, subscriptions, reading progress and logs, streaks,
-- preferences and games have no counterpart here and stay behind, and so do roles: an editor or
-- an admin there is a member here like anyone else. Discord and emailed-code accounts are matched
-- by their email alone.
set default_transaction_read_only = on;

with people as (
  select
    u.id,
    lower(btrim(u.email)) as email,
    case when u.auth_id like 'google:%' then substr(u.auth_id, 8) end as google_sub,
    case when u.auth_id like 'apple:%' then substr(u.auth_id, 7) end as apple_sub
  from public.users u
  where u.is_active and btrim(u.email) <> ''
),
marks as (
  -- The note comes first, so its words stand over a collection's.
  select n.user_id, n.verse_key, n.content as note, n.tags, n.created_at, 1 as rank
  from public.notes n where n.scripture = 'quran'
  union all
  select c.user_id, e.verse_key, '', array[c.name], e.created_at, 2
  from public.bookmark_entries e join public.bookmark_categories c on c.id = e.category_id
  where e.scripture = 'quran'
  union all
  select c.user_id, v.verse_key, v.note, array[c.name], v.created_at, 3
  from public.collection_verses v join public.collections c on c.id = v.collection_id
  where v.scripture = 'quran'
  union all
  select b.user_id, b.verse_key, '', '{}', b.created_at, 4
  from public.bookmarks b where b.scripture = 'quran'
),
-- "2:255" as this stack writes a verse key: no spaces, no leading zeros. Anything else stays.
keyed as (
  select m.*, (split_part(k, ':', 1)::integer)::text || ':' || (split_part(k, ':', 2)::integer)::text as ref
  from marks m, lateral (select replace(m.verse_key, ' ', '') as k) s
  where k ~ '^[0-9]{1,3}:[0-9]{1,3}$'
),
staged as (
  select
    p.email, p.google_sub, p.apple_sub,
    coalesce(jsonb_agg(jsonb_build_object(
      'kind', 'verse', 'ref', k.ref, 'note', coalesce(k.note, ''), 'tags', to_jsonb(coalesce(k.tags, '{}')),
      'created_at', k.created_at
    ) order by k.rank, k.created_at) filter (where k.ref is not null), '[]') as bookmarks
  from people p left join keyed k on k.user_id = p.id
  group by p.id, p.email, p.google_sub, p.apple_sub
)
select format(
  'insert into public.legacy_accounts (email, google_sub, apple_sub, bookmarks) values (%L, %L, %L, %L) '
  'on conflict (email) do update set google_sub = excluded.google_sub, apple_sub = excluded.apple_sub, '
  'bookmarks = excluded.bookmarks where legacy_accounts.claimed_at is null;',
  email, google_sub, apple_sub, bookmarks
)
from staged
where jsonb_array_length(bookmarks) > 0
order by email;
