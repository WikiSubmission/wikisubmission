-- Database cleanups before launch (docs/Audits/2026-10-17-launch-audit.md, section H): indexes,
-- search paths, policy plans, checks on text enums, time-ordered keys, dead columns, and the
-- functions whose leading parameter is optional.

/* Indexes. */

-- Each duplicates another index's leading columns. The partial unique index on
-- ai_chat_usage.user_id becomes a whole one, which allows any number of nulls just the same and
-- serves the foreign key.
drop index public.ai_messages_conversation_idx;
drop index public.ai_positions_work;
drop index public.ai_chat_usage_user_id_idx;
drop index public.ai_chat_usage_user;
create unique index ai_chat_usage_user on public.ai_chat_usage (user_id);

-- Lookups by a stored file, and the prunes by age.
create index library_resources_storage_path on public.library_resources (storage_path);
create index notification_deliveries_created_at on public.notification_deliveries (created_at);
create index notification_emails_created_at on public.notification_emails (created_at);
create index notification_devices_seen_at on public.notification_devices (seen_at);

/* Every function in public runs with an empty search_path, but two. The vector searches need the
   extensions schema for their operators. search_fold is folded into the Quran search's query for
   every verse it reads, and a set search_path stops that, costing the search half again its time;
   it calls built-ins alone, which pg_catalog resolves before any schema on the path. The other
   bodies already name every object's schema. */

alter function public.account_name(public.profiles) set search_path = '';
alter function public.arabic_form(text) set search_path = '';
alter function public.document_plain(jsonb) set search_path = '';
alter function public.guard_role_rank() set search_path = '';
alter function public.handle_new_user() set search_path = '';
alter function public.handle_user_email() set search_path = '';
alter function public.handle_user_providers() set search_path = '';
alter function public.has_role(public.app_role) set search_path = '';
alter function public.keep_an_admin() set search_path = '';
alter function public.passage_source() set search_path = '';
alter function public.record_content_change() set search_path = '';
alter function public.record_role_change() set search_path = '';
alter function public.refuse_content_truncate() set search_path = '';
alter function public.remove_religion() set search_path = '';
alter function public.role_rank(public.app_role) set search_path = '';
alter function public.short_name(text) set search_path = '';
alter function public.team() set search_path = '';
alter function public.touch_updated_at() set search_path = '';
alter function public.uuid7(timestamptz) set search_path = '';
alter function public.viewer_role() set search_path = '';

/* Policies ask has_role once a query, not once a row. */

alter policy "Members read their own messages" on public.ai_messages using (
  exists (
    select 1 from public.ai_conversations c
    where c.id = conversation_id and c.user_id = (select auth.uid())
  )
  and (not protected or (select public.has_role('contributor')))
);
alter policy "Keepers read locations" on public.locations using (
  (select public.has_role('contributor'))
  or exists (
    select 1 from public.community_locations cl
    join public.communities c on c.id = cl.community_id
    where cl.location_id = locations.id and c.published
  )
);

/* Text enums say what they hold. */

alter table public.graphics_runs add constraint graphics_runs_size_check
  check (size in ('1024x1024', '1536x1024', '1024x1536'));
alter table public.media add constraint media_category_check
  check (category in ('programs', 'sermons', 'audios'));
-- A provider's reason, as APNs or Web Push gave it: short, one line, and only on a device turned off.
alter table public.notification_devices add constraint notification_devices_disabled_reason_check
  check (disabled_reason is null or (disabled_at is not null and length(disabled_reason) between 1 and 200
    and disabled_reason !~ '[[:cntrl:]]'));
alter table public.online_communities add constraint online_communities_language_check
  check (language ~ '^[a-z]{2,3}(-[A-Z]{2})?$');
-- Everything, or a Library section's slug.
alter table public.ai_conversations drop constraint ai_conversations_scope_check;
alter table public.ai_conversations add constraint ai_conversations_scope_check
  check (char_length(scope) <= 60 and scope ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

/* The notification tables' keys are time-ordered, as every other table's. */

alter table public.notification_devices alter column id set default public.uuid7();
alter table public.notification_deliveries alter column id set default public.uuid7();
alter table public.notification_runs alter column id set default public.uuid7();
alter table public.notification_emails alter column id set default public.uuid7();
alter table public.notification_announcements alter column id set default public.uuid7();

/* Dead columns. The Library supersedes media and newsletters as the AI's sources: the index reads
   each work's text from library_text_parts, and the two tables only feed a work's first import
   and the archive's own pages. */

alter table public.media drop column youtube_timestamp;
alter table public.media drop column end_timestamp;
alter table public.newsletters drop column html_tag;

/* The workers' names. */

comment on table public.quran_suggestion_runs is 'One row per run of cron-suggest: when, whether it published, how many cards, and the reasons when not.';
comment on table public.quran_suggestions is 'Places to begin on the Quran''s front page. Written by the cron-suggest worker on a schedule.';

/* An optional key comes last and defaults to null, so a caller making a new row leaves it out. */

drop function public.save_library_work(uuid, integer, jsonb);
create function public.save_library_work(p_data jsonb, p_work uuid default null, p_revision integer default null)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare w uuid := p_work; connector text;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may change the Library'; end if;
  if w is null then
    select id into connector from public.ai_sources where kind = case p_data->>'format'
        when 'book' then 'book' when 'recording' then 'recording' when 'newsletter' then 'newsletter'
        when 'article' then 'post' else 'file' end order by id limit 1;
    if connector is null then raise exception 'no source connector for this format'; end if;
    w := public.uuid7();
    insert into public.library_works(id, slug, shelf_id, source_id, source_key, title, format, status)
      values (w, p_data->>'slug', (p_data->>'shelf')::uuid, connector, 'manual:' || w, p_data->>'title',
        coalesce(p_data->>'format', 'document'), coalesce(p_data->>'status', 'published'));
  else
    perform public.library_touch(w, p_revision);
  end if;
  update public.library_works set
    title = coalesce(p_data->>'title', title),
    publisher = coalesce(p_data->>'publisher', publisher), format = coalesce(p_data->>'format', format),
    description = coalesce(p_data->>'description', description),
    shelf_id = coalesce((p_data->>'shelf')::uuid, shelf_id),
    published_on = case when p_data ? 'published_on' then nullif(p_data->>'published_on', '')::date else published_on end
  where id = w;
  if p_data ? 'author' then perform public.library_credit(w, p_data->>'author'); end if;
  return w;
end $$;

drop function public.add_library_resource(uuid, integer, jsonb);
create function public.add_library_resource(p_work uuid, p_data jsonb, p_revision integer default null)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare result uuid;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may change the Library'; end if;
  perform public.library_touch(p_work, p_revision);
  insert into public.library_resources(work_id, kind, label, url, storage_path, file_hash, media_type, size_bytes)
    values (p_work, p_data->>'kind', coalesce(p_data->>'label', ''), p_data->>'url', p_data->>'storage_path',
      p_data->>'file_hash', p_data->>'media_type', (p_data->>'size_bytes')::bigint)
    on conflict (work_id, storage_path) do update set label = excluded.label
    returning id into result;
  return result;
end $$;

drop function public.save_library_topic(uuid, integer, text, text);
create function public.save_library_topic(p_title text, p_slug text, p_id uuid default null, p_revision integer default null)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare result uuid;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may name topics'; end if;
  if p_id is null then
    insert into public.library_topics(title, slug) values (p_title, p_slug) returning id into result;
  else
    update public.library_topics set title = p_title, revision = revision + 1
      where id = p_id and revision = p_revision returning id into result;
  end if;
  if result is null then raise exception 'changed since this editor opened'; end if;
  return result;
end $$;

drop function public.save_library_author(uuid, integer, text, text);
create function public.save_library_author(p_name text, p_slug text, p_id uuid default null, p_revision integer default null)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare result uuid;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may name authors'; end if;
  if p_id is null then
    insert into public.library_authors(name, slug) values (btrim(p_name), p_slug) returning id into result;
  else
    update public.library_authors set name = btrim(p_name), slug = p_slug, revision = revision + 1
      where id = p_id and revision = p_revision returning id into result;
  end if;
  if result is null then raise exception 'changed since this editor opened'; end if;
  return result;
end $$;

drop function public.save_library_shelf(uuid, integer, jsonb);
create function public.save_library_shelf(p_data jsonb, p_id uuid default null, p_revision integer default null)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare result uuid := p_id;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may arrange shelves'; end if;
  if result is null then
    insert into public.library_shelves(parent_id, slug, title, description, sort, position)
      values ((p_data->>'parent')::uuid, p_data->>'slug', p_data->>'title', coalesce(p_data->>'description', ''),
        coalesce(p_data->>'sort', 'title'),
        coalesce((p_data->>'position')::integer, (select coalesce(max(position) + 1, 0) from public.library_shelves
          where parent_id is not distinct from (p_data->>'parent')::uuid)))
      returning id into result;
  else
    update public.library_shelves set title = coalesce(p_data->>'title', title),
      description = coalesce(p_data->>'description', description), sort = coalesce(p_data->>'sort', sort),
      position = coalesce((p_data->>'position')::integer, position), revision = revision + 1
      where id = p_id and revision = p_revision;
    if not found then raise exception 'changed since this editor opened'; end if;
  end if;
  return result;
end $$;

drop function public.save_ai_position(uuid, integer, jsonb);
create function public.save_ai_position(p_data jsonb, p_id uuid default null, p_revision integer default null)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare result uuid := p_id; next_statement text; next_voice text;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may write positions'; end if;
  next_statement := nullif(btrim(regexp_replace(coalesce(p_data->>'statement', ''), '\s+', ' ', 'g')), '');
  next_voice := p_data->>'voice';
  if next_voice is not null and next_voice not in ('khalifa', 'quran', 'other') then
    raise exception 'the voice is his, the Quran''s or another''s';
  end if;
  if result is null then
    if next_statement is null then raise exception 'a statement is required'; end if;
    if not exists (select 1 from public.library_works where id = (p_data->>'work')::uuid) then
      raise exception 'no such work';
    end if;
    insert into public.ai_positions (work_id, statement, voice)
      values ((p_data->>'work')::uuid, next_statement, coalesce(next_voice, 'khalifa'))
      returning id into result;
  else
    perform public.ai_position_touch(result, p_revision);
    update public.ai_positions set
      statement = coalesce(next_statement, statement),
      voice = coalesce(next_voice, voice),
      state = case when next_statement is not null and next_statement <> statement and state = 'approved'
        then 'proposed' else state end
      where id = result;
  end if;
  return result;
end $$;

revoke all on function
  public.save_library_work(jsonb, uuid, integer),
  public.add_library_resource(uuid, jsonb, integer),
  public.save_library_topic(text, text, uuid, integer),
  public.save_library_author(text, text, uuid, integer),
  public.save_library_shelf(jsonb, uuid, integer),
  public.save_ai_position(jsonb, uuid, integer)
from public, anon, authenticated;
grant execute on function
  public.save_library_work(jsonb, uuid, integer),
  public.add_library_resource(uuid, jsonb, integer),
  public.save_library_topic(text, text, uuid, integer),
  public.save_library_author(text, text, uuid, integer),
  public.save_library_shelf(jsonb, uuid, integer),
  public.save_ai_position(jsonb, uuid, integer)
to authenticated, service_role;
