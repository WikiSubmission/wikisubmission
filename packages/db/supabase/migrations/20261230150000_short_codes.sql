-- A record is addressed by a short code, as Studio's files are: capitals and digits led by a letter,
-- with no vowel, 0 or 1, so none is a word. Six for most, eight where rows run to the many
-- thousands. The id stays the key and still opens every address. Members, devices and shared chats
-- keep the id alone: a shared chat is opened by whoever holds its address.

-- With a table, a code no row of it has.
create function public.short_code(p_length int default 6, p_table regclass default null) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v text; taken boolean;
begin
  loop
    select substr('BCDFGHJKLMNPQRSTVWXYZ', 1 + floor(random() * 21)::int, 1)
      || string_agg(substr('23456789BCDFGHJKLMNPQRSTVWXYZ', 1 + floor(random() * 29)::int, 1), '')
      into v from generate_series(2, p_length);
    exit when p_table is null;
    execute format('select exists (select from %s where code = $1)', p_table) into taken using v;
    exit when not taken;
  end loop;
  return v;
end $$;
revoke all on function public.short_code(int, regclass) from public, anon, authenticated;
grant execute on function public.short_code(int, regclass) to service_role;

do $$
declare t record;
begin
  for t in select * from (values
    ('music_tracks', 6), ('music_sounds', 6), ('music_artists', 6), ('music_genres', 6),
    ('library_works', 6), ('library_shelves', 6), ('library_topics', 6), ('library_authors', 6),
    ('library_resources', 6), ('contacts', 6), ('community_meetups', 6), ('locations', 6),
    ('notices', 6), ('whats_new_editions', 6), ('suggestions', 6),
    ('ai_positions', 8), ('ai_documents', 8), ('ai_runs', 8)) v(name, length)
  loop
    -- The rows there are get their codes as the column is made, before any can be compared, so two
    -- that agree are made again.
    loop
      begin
        execute format('alter table public.%I add column code text not null default public.short_code(%s)
          constraint %I check (code ~ ''^[B-DF-HJ-NP-TV-Z][2-9B-DF-HJ-NP-TV-Z]{%s}$'')
          constraint %I unique', t.name, t.length, t.name || '_code_shape', t.length - 1, t.name || '_code');
        exit;
      exception when unique_violation then null;
      end;
    end loop;
    execute format('alter table public.%I alter column code set default public.short_code(%s, %L)',
      t.name, t.length, 'public.' || t.name);
  end loop;
end $$;

-- Studio's codes are the same ones, from here.
alter table public.studio_assets alter column code set default public.short_code(6, 'public.studio_assets');
alter table public.studio_albums alter column code set default public.short_code(6, 'public.studio_albums');
drop function public.studio_code();

-- The catalog says a work's code after what it said before.
create or replace view public.library_catalog with (security_invoker = true) as
 SELECT w.id,
    w.slug,
    w.title,
    public.library_credit_line(w.id) AS author,
    w.publisher,
    w.format,
    w.description,
    w.published_on,
    w."position",
    w.status,
    w.access,
    w.ai_allowed,
    w.attention,
    w.created_at,
    w.updated_at,
    w.shelf_id,
    s.slug AS shelf_slug,
    s.title AS shelf_title,
    COALESCE(p.id, s.id) AS section_id,
    COALESCE(p.slug, s.slug) AS section_slug,
    COALESCE(p.title, s.title) AS section_title,
    ARRAY( SELECT library_work_topics.topic_id
           FROM public.library_work_topics
          WHERE (library_work_topics.work_id = w.id)) AS topic_ids,
    ARRAY( SELECT library_work_authors.author_id
           FROM public.library_work_authors
          WHERE (library_work_authors.work_id = w.id)
          ORDER BY library_work_authors."position") AS author_ids,
    ARRAY( SELECT r.kind
           FROM public.library_resources r
          WHERE ((r.work_id = w.id) AND (r.storage_path IS NOT NULL))
          ORDER BY r.kind) AS hosted,
    ARRAY( SELECT r.kind
           FROM public.library_resources r
          WHERE ((r.work_id = w.id) AND (r.url ~~ 'https://%'::text))
          ORDER BY r.kind) AS linked,
        CASE
            WHEN (s.card_line <> 'auto'::text) THEN s.card_line
            ELSE COALESCE(p.card_line, 'auto'::text)
        END AS card_line,
    w.code
   FROM ((public.library_works w
     JOIN public.library_shelves s ON ((s.id = w.shelf_id)))
     LEFT JOIN public.library_shelves p ON ((p.id = s.parent_id)));

-- A kept file's address that names a file taken off its work, by its code or its id: the code of the
-- file that took its place, or none, and the work.
create index content_changes_file_code on public.content_changes ((old_value->>'code'))
  where table_name = 'library_resources' and operation = 'delete';
create function public.library_file_led(p_address text) returns table(file text, slug text)
language sql stable security definer set search_path = '' as $$
  select
    (select (array_agg(r.code))[1] from public.library_resources r
      where r.work_id = w.id and r.storage_path is not null
        and r.media_type = gone.old_value->>'media_type'
      having count(*) = 1),
    w.slug
  from (
    select c.old_value from public.content_changes c
    where c.table_name = 'library_resources' and c.operation = 'delete'
      and (c.row_key = jsonb_build_object('id', p_address) or c.old_value->>'code' = p_address)
      and c.old_value->>'storage_path' is not null
    order by c.id desc limit 1
  ) gone
  join public.library_works w on w.id = (gone.old_value->>'work_id')::uuid
  where public.library_work_visible(w.id) or public.has_role('contributor');
$$;
revoke all on function public.library_file_led(text) from public;
grant execute on function public.library_file_led(text) to anon, authenticated, service_role;
