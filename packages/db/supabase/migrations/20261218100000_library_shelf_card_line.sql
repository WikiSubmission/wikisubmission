-- A shelf chooses what its works' cards say beside their titles (`card_line`), set on the
-- shelf's sheet on the dashboard: who made the work, its date, its publisher, its kind, nothing,
-- or `auto`, where the card works it out from what the record holds. A series left on `auto`
-- takes its section's choice, so a section set once speaks for its series. The catalog carries
-- the choice that applies to each work, so every reader of a work's row (the site, the apps)
-- draws its card without a second read of the shelves.
alter table public.library_shelves
  add column card_line text not null default 'auto'
  constraint library_shelves_card_line_check
    check (card_line in ('auto', 'author', 'date', 'publisher', 'kind', 'none'));
comment on column public.library_shelves.card_line is
  'What the shelf''s cards say beside a title: auto (worked out from the record), author, date, publisher, kind, or none. A series on auto takes its section''s.';

-- The view as it stood, with the choice that applies to the work added at its end.
create or replace view public.library_catalog with (security_invoker = true) as
  select w.id,
    w.slug,
    w.title,
    public.library_credit_line(w.id) as author,
    w.publisher,
    w.format,
    w.description,
    w.published_on,
    w.position,
    w.status,
    w.access,
    w.ai_allowed,
    w.attention,
    w.created_at,
    w.updated_at,
    w.shelf_id,
    s.slug as shelf_slug,
    s.title as shelf_title,
    coalesce(p.id, s.id) as section_id,
    coalesce(p.slug, s.slug) as section_slug,
    coalesce(p.title, s.title) as section_title,
    array(select library_work_topics.topic_id
      from public.library_work_topics
      where library_work_topics.work_id = w.id) as topic_ids,
    array(select library_work_authors.author_id
      from public.library_work_authors
      where library_work_authors.work_id = w.id
      order by library_work_authors.position) as author_ids,
    array(select r.kind
      from public.library_resources r
      where r.work_id = w.id and r.storage_path is not null
      order by r.kind) as hosted,
    array(select r.kind
      from public.library_resources r
      where r.work_id = w.id and r.url like 'https://%'
      order by r.kind) as linked,
    case when s.card_line <> 'auto' then s.card_line else coalesce(p.card_line, 'auto') end as card_line
  from public.library_works w
    join public.library_shelves s on s.id = w.shelf_id
    left join public.library_shelves p on p.id = s.parent_id;

create or replace function public.save_library_shelf(p_data jsonb, p_id uuid default null, p_revision integer default null)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare result uuid := p_id;
begin
  if not public.can_contribute('library') then raise exception 'only a contributor may arrange shelves'; end if;
  if result is null then
    insert into public.library_shelves(parent_id, slug, title, description, sort, position, visibility, card_line)
      values ((p_data->>'parent')::uuid, p_data->>'slug', p_data->>'title', coalesce(p_data->>'description', ''),
        coalesce(p_data->>'sort', 'title'),
        coalesce((p_data->>'position')::integer, (select coalesce(max(position) + 1, 0) from public.library_shelves
          where parent_id is not distinct from (p_data->>'parent')::uuid)),
        coalesce(p_data->>'visibility', 'visible'),
        coalesce(p_data->>'card_line', 'auto'))
      returning id into result;
  else
    update public.library_shelves set title = coalesce(p_data->>'title', title),
      description = coalesce(p_data->>'description', description), sort = coalesce(p_data->>'sort', sort),
      position = coalesce((p_data->>'position')::integer, position),
      visibility = coalesce(p_data->>'visibility', visibility),
      card_line = coalesce(p_data->>'card_line', card_line), revision = revision + 1
      where id = p_id and revision = p_revision;
    if not found then raise exception 'changed since this editor opened'; end if;
  end if;
  return result;
end $$;
