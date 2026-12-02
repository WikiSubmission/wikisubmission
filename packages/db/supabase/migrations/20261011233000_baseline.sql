-- The schema as of 2026-10-11, in one file, in place of the 2026-10-07 baseline and the sixty-two
-- migrations after it (git keeps them). It is schema only: content comes from production through
-- pnpm db sync, runtime rows from the fixtures. Production recorded this version as applied instead of replaying it
-- (docs/Runbooks/database-changes.md, The baseline).
--
-- The body between the role and the tail is pg_dump's, through supabase db dump --local, without
-- its owner lines, so objects belong to whoever applies it: postgres locally, supabase_admin in
-- production. What a dump of public leaves out is written by hand: the read-only role, the
-- triggers on auth.users, the privileges of the security definer searches, the Storage buckets
-- and their policies, and the defaults of the role production migrates as.

-- The read-only role the drift check and pnpm db sync use. It reads the content tables (granted
-- below, table by table) and the migration history, past row security, and writes nothing; it
-- has no password until the operator gives it one in production (docs/Runbooks/hosting.md).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'drift_reader') THEN
    CREATE ROLE drift_reader LOGIN BYPASSRLS;
  END IF;
END
$$;
ALTER ROLE drift_reader SET default_transaction_read_only = on;

-- A new object in public starts closed to the browser roles, before the first one is made: the
-- stock defaults grant them everything, and the grants below open exactly what the site reads.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM public, anon, authenticated;




SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "hypopg" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "index_advisor" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "vector" WITH SCHEMA "extensions";






CREATE TYPE "public"."app_role" AS ENUM (
    'member',
    'contributor',
    'council',
    'developer',
    'admin',
    'board'
);




COMMENT ON TYPE "public"."app_role" IS 'Ordered: each role holds every right of the ones before it. Add new roles in rank order.';


SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "email" "text",
    "display_name" "text" DEFAULT ''::"text" NOT NULL,
    "avatar_url" "text",
    "role" "public"."app_role" DEFAULT 'member'::"public"."app_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "providers" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "bio" "text" DEFAULT ''::"text" NOT NULL,
    "community_id" "text",
    "religion" "text",
    "religion_affirmed_at" timestamp with time zone,
    CONSTRAINT "profiles_bio_length" CHECK (("length"("bio") <= 2000)),
    CONSTRAINT "profiles_community_submitter" CHECK ((("community_id" IS NULL) OR (NOT ("religion" IS DISTINCT FROM 'submitter'::"text")))),
    CONSTRAINT "profiles_display_name_length" CHECK (("length"("display_name") <= 100)),
    CONSTRAINT "profiles_religion_check" CHECK (("religion" = ANY (ARRAY['submitter'::"text", 'muslim'::"text", 'christian'::"text", 'christian-nontrinitarian'::"text", 'jewish'::"text", 'buddhist'::"text", 'hindu'::"text", 'bahai'::"text", 'sikh'::"text", 'agnostic-atheist'::"text", 'undecided'::"text", 'other'::"text"])))
);




COMMENT ON TABLE "public"."profiles" IS 'One row per account. Created by a trigger on auth.users; the role is the only field an admin edits.';



COMMENT ON COLUMN "public"."profiles"."providers" IS 'The sign-in providers Auth has linked (apple, google, email), copied from auth.users by trigger.';



COMMENT ON COLUMN "public"."profiles"."bio" IS 'A few sentences about the person, for the Organization page.';



COMMENT ON COLUMN "public"."profiles"."community_id" IS 'The community the person belongs to; its members edit its rows whatever their role.';



COMMENT ON COLUMN "public"."profiles"."religion" IS 'The person''s religion, in their own word (packages/db/src/religions.ts); null until they give it.';



COMMENT ON COLUMN "public"."profiles"."religion_affirmed_at" IS 'When they last affirmed before God that their religion is true; null on the rows set before the affirmation existed.';



CREATE OR REPLACE FUNCTION "public"."account_name"("p" "public"."profiles") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'public'
    AS $$
    select left(coalesce(nullif(btrim(p.display_name), ''), nullif(split_part(p.email, '@', 1), ''), 'Member'), 80);
  $$;




CREATE OR REPLACE FUNCTION "public"."add_library_resource"("p_work" "uuid", "p_revision" integer, "p_data" "jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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




CREATE OR REPLACE FUNCTION "public"."ai_chat_allowance"("p_user" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("messages" integer, "deeper" integer, "per_minute" integer, "concurrent" integer)
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select case when p_user is not null then member_messages else guest_messages end,
         case when p_user is not null then member_deeper else 0 end,
         case when p_user is not null then member_per_minute else guest_per_minute end, 1
  from public.ai_limit_settings();
$$;




CREATE OR REPLACE FUNCTION "public"."ai_library_makeup"() RETURNS TABLE("section_slug" "text", "section_title" "text", "documents" bigint, "passages" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select coalesce(p.slug, s.slug), coalesce(p.title, s.title), count(distinct d.id), count(ps.id)
  from public.ai_documents d
  join public.library_works w on w.id = d.library_work_id
  join public.library_shelves s on s.id = w.shelf_id
  left join public.library_shelves p on p.id = s.parent_id
  left join public.ai_passages ps on ps.document_id = d.id
  where d.enabled and public.has_role('developer')
  group by 1, 2, coalesce(p.position, s.position)
  order by coalesce(p.position, s.position), 2;
$$;




CREATE OR REPLACE FUNCTION "public"."ai_library_shelves"() RETURNS TABLE("id" "uuid", "parent_id" "uuid", "slug" "text", "title" "text", "shelf_position" integer, "ai_enabled" boolean, "ai_weight" numeric, "documents" bigint, "passages" bigint, "failed" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select s.id, s.parent_id, s.slug, s.title, s.position, s.ai_enabled, s.ai_weight,
    count(distinct d.id) filter (where d.enabled),
    coalesce(sum(d.passage_count) filter (where d.enabled), 0)::bigint,
    count(distinct d.id) filter (where d.last_error is not null)
  from public.library_shelves s
  left join public.library_works w on w.shelf_id = s.id
  left join public.ai_documents d on d.library_work_id = w.id
  where public.has_role('developer')
  group by s.id
  order by s.position, s.title;
$$;




CREATE OR REPLACE FUNCTION "public"."ai_limit_settings"() RETURNS TABLE("guest_messages" integer, "member_messages" integer, "member_deeper" integer, "guest_per_minute" integer, "member_per_minute" integer, "service_answers" integer, "service_tokens" bigint, "guest_overviews" integer, "service_searches" integer, "service_overview_tokens" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select coalesce(l.guest_messages, 5), coalesce(l.member_messages, 30), coalesce(l.member_deeper, 5),
    coalesce(l.guest_per_minute, 2), coalesce(l.member_per_minute, 5),
    coalesce(l.service_answers, 3000), coalesce(l.service_tokens, 20000000::bigint),
    coalesce(l.guest_overviews, 100), coalesce(l.service_searches, 30000),
    coalesce(l.service_overview_tokens, 8000000::bigint)
  from (values(1)) v(n) left join public.ai_limits l on l.id = 'default';
$$;




CREATE OR REPLACE FUNCTION "public"."arabic_form"("word" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE STRICT PARALLEL SAFE
    SET "search_path" TO 'public'
    AS $$
  select replace(
    regexp_replace(word, '[ً-ٰٟـۖ-ۭ࣓-ࣿ]', '', 'g'),
    'ٱ', 'ا'
  )
$$;




COMMENT ON FUNCTION "public"."arabic_form"("word" "text") IS 'An Arabic word without its vowel and recitation marks, alef wasla read as alef: the form its spellings share.';



CREATE OR REPLACE FUNCTION "public"."community_history"("c" "text", "max_rows" integer DEFAULT 40) RETURNS TABLE("id" "uuid", "table_name" "text", "row_key" "jsonb", "operation" "text", "column_name" "text", "old_value" "jsonb", "new_value" "jsonb", "changed_at" timestamp with time zone, "actor" "uuid", "actor_name" "text", "actor_label" "text", "actor_role" "text", "subject" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('contributor') then
    raise exception 'not yours to read' using errcode = '42501';
  end if;
  return query
  select ch.id, ch.table_name, ch.row_key, ch.operation, ch.column_name, ch.old_value,
    ch.new_value, ch.changed_at, ch.actor,
    coalesce(nullif(p.display_name, ''), split_part(p.email, '@', 1)),
    ch.actor_label, ch.actor_role,
    -- The person or place an edit was about, by the name it has now, or had when it went.
    case
      when ch.table_name in ('contacts', 'community_contacts')
        then coalesce(t.name, ch.old_value ->> 'name')
      when ch.table_name in ('locations', 'community_locations')
        then coalesce(nullif(l.name, ''), nullif(l.address, ''), ch.old_value ->> 'name')
    end
  from public.content_changes ch
  left join public.profiles p on p.id = ch.actor
  left join public.contacts t on t.id = case ch.table_name
      when 'contacts' then (ch.row_key ->> 'id')::uuid
      when 'community_contacts' then (ch.row_key ->> 'contact_id')::uuid
    end
  left join public.locations l on l.id = case ch.table_name
      when 'locations' then (ch.row_key ->> 'id')::uuid
      when 'community_locations' then (ch.row_key ->> 'location_id')::uuid
    end
  where (ch.table_name = 'communities' and ch.row_key ->> 'id' = c)
    or (ch.table_name in ('community_contacts', 'community_locations')
      and ch.row_key ->> 'community_id' = c)
    -- A meetup's whole row is logged when it is made or removed; an edit names its row alone.
    or (ch.table_name = 'community_meetups' and (
      coalesce(ch.new_value, ch.old_value) ->> 'community_id' = c
      or exists (
        select 1 from public.community_meetups m
        where m.community_id = c
          and m.id = case when ch.table_name = 'community_meetups' then (ch.row_key ->> 'id')::uuid end)))
    -- A shared contact's or location's edits, while this community lists it and since it linked it.
    or (ch.table_name = 'contacts' and ch.operation = 'update' and exists (
      select 1 from public.community_contacts cc
      where cc.community_id = c
        and cc.contact_id = case when ch.table_name = 'contacts' then (ch.row_key ->> 'id')::uuid end)
      and ch.changed_at >= coalesce((
        select max(k.changed_at) from public.content_changes k
        where k.table_name = 'community_contacts' and k.operation = 'insert'
          and k.row_key ->> 'community_id' = c and k.row_key ->> 'contact_id' = ch.row_key ->> 'id'
      ), '-infinity'))
    or (ch.table_name = 'locations' and ch.operation = 'update' and exists (
      select 1 from public.community_locations cl
      where cl.community_id = c
        and cl.location_id = case when ch.table_name = 'locations' then (ch.row_key ->> 'id')::uuid end)
      and ch.changed_at >= coalesce((
        select max(k.changed_at) from public.content_changes k
        where k.table_name = 'community_locations' and k.operation = 'insert'
          and k.row_key ->> 'community_id' = c and k.row_key ->> 'location_id' = ch.row_key ->> 'id'
      ), '-infinity'))
  order by ch.changed_at desc, ch.id desc
  limit greatest(1, least(coalesce(max_rows, 40), 200));
end;
$$;




COMMENT ON FUNCTION "public"."community_history"("c" "text", "max_rows" integer) IS 'One community''s part of the content log, for whoever may edit it: the community, its meetups, its contact and location links and the edits to those while linked, newest first, with who made each and what it was about.';



CREATE OR REPLACE FUNCTION "public"."document_plain"("v" "jsonb") RETURNS "text"
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO 'public'
    AS $$
declare
  out text;
begin
  case jsonb_typeof(v)
    when 'object' then
      if v ? 't' then
        return v ->> 't';
      elsif v ? 'br' or v ? 'tab' then
        return ' ';
      elsif v ? 'alt' then
        return v ->> 'alt';
      end if;
      select string_agg(public.document_plain(v -> k), ' ' order by o) into out
      from unnest(array['marker', 'caption', 'runs', 'value', 'items', 'rows', 'blocks', 'notes'])
        with ordinality as keys(k, o)
      where v ? k;
      return out;
    when 'array' then
      -- An array of runs reads as one line; any other array is a list of parts.
      if jsonb_typeof(v -> 0) = 'object' and (v -> 0) ?| array['t', 'br', 'tab', 'img'] then
        select string_agg(coalesce(public.document_plain(e), ''), '' order by i) into out
        from jsonb_array_elements(v) with ordinality as a(e, i);
      else
        select string_agg(public.document_plain(e), ' ' order by i) into out
        from jsonb_array_elements(v) with ordinality as a(e, i);
      end if;
      return out;
    when 'string' then
      return v #>> '{}';
    else
      return null;
  end case;
end
$$;




COMMENT ON FUNCTION "public"."document_plain"("v" "jsonb") IS 'The plain text of a document block''s content, for search.';



CREATE OR REPLACE FUNCTION "public"."finish_ai_chat"("p_subject" "text", "p_request" "uuid", "p_refund" boolean) RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
  update public.ai_chat_usage set
    messages = messages - case when p_refund then 1 else 0 end,
    deeper = deeper - case when p_refund and active_deep then 1 else 0 end,
    active_request = null, active_until = null, active_deep = false
  where subject = p_subject and active_request = p_request;
$$;




CREATE OR REPLACE FUNCTION "public"."guard_role_rank"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  mine integer;
begin
  if auth.uid() is null then return new; end if;
  mine := public.role_rank(public.viewer_role());
  if public.role_rank(new.role) > mine then
    raise exception 'a role above your own';
  end if;
  if public.role_rank(old.role) > mine then
    raise exception 'a person above your own role';
  end if;
  return new;
end
$$;




CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  insert into public.profiles (id, email, display_name, avatar_url, providers)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
    coalesce(
      (select array_agg(p) from jsonb_array_elements_text(new.raw_app_meta_data -> 'providers') as p),
      '{}'
    )
  )
  on conflict (id) do update set email = excluded.email, providers = excluded.providers;
  return new;
end
$$;




CREATE OR REPLACE FUNCTION "public"."handle_user_email"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end
$$;




CREATE OR REPLACE FUNCTION "public"."handle_user_providers"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  update public.profiles
    set providers = coalesce(
      (select array_agg(p) from jsonb_array_elements_text(new.raw_app_meta_data -> 'providers') as p),
      '{}'
    )
    where id = new.id;
  return new;
end
$$;




CREATE OR REPLACE FUNCTION "public"."has_role"("minimum" "public"."app_role") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select coalesce(public.role_rank(public.viewer_role()) >= public.role_rank(minimum), false);
$$;




CREATE OR REPLACE FUNCTION "public"."import_library_work"("p_source" "text", "p_key" "text", "p_data" "jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare w uuid; section uuid; shelf uuid; item jsonb; has_text boolean;
begin
  insert into public.library_shelves(slug, title, sort, position)
    values (p_data#>>'{shelf,section,slug}', p_data#>>'{shelf,section,title}',
      coalesce(p_data#>>'{shelf,section,sort}', 'title'), coalesce((p_data#>>'{shelf,section,position}')::integer, 0))
    on conflict (slug) do nothing;
  select id into section from public.library_shelves where slug = p_data#>>'{shelf,section,slug}';
  shelf := section;
  if p_data#>'{shelf,series}' is not null and p_data#>'{shelf,series}' <> 'null'::jsonb then
    insert into public.library_shelves(parent_id, slug, title, sort, position)
      values (section, p_data#>>'{shelf,series,slug}', p_data#>>'{shelf,series,title}',
        coalesce(p_data#>>'{shelf,series,sort}', 'title'), coalesce((p_data#>>'{shelf,series,position}')::integer, 0))
      on conflict (slug) do nothing;
    select id into shelf from public.library_shelves where slug = p_data#>>'{shelf,series,slug}';
  end if;

  select id into w from public.library_works where source_id = p_source and source_key = p_key for update;
  if w is not null and (select import_hash from public.library_works where id = w) is not distinct from p_data->>'import_hash' then
    return w;
  end if;
  has_text := jsonb_array_length(coalesce(p_data->'parts', '[]')) > 0 or p_data->'domain_ref' is not null;
  if w is null then
    insert into public.library_works(slug, shelf_id, source_id, source_key, title, format, ai_allowed)
      values (p_data->>'slug', shelf, p_source, p_key, p_data->>'title', p_data->>'format', has_text)
      returning id into w;
  else
    delete from public.library_text_parts where work_id = w;
    -- The links are the source's to replace; a kept file stays unless the import names it anew.
    delete from public.library_resources where work_id = w and storage_path is null;
  end if;
  update public.library_works set shelf_id = shelf, title = p_data->>'title',
    publisher = coalesce(p_data->>'publisher', ''),
    format = p_data->>'format', description = coalesce(p_data->>'description', ''),
    published_on = (p_data->>'published_on')::date, position = (p_data->>'position')::integer,
    authority = coalesce(p_data->>'authority', 'unresolved'),
    domain_ref = nullif(p_data->'domain_ref', 'null'::jsonb), meta = coalesce(p_data->'meta', '{}'),
    import_hash = p_data->>'import_hash', updated_at = now(),
    attention = case when coalesce((p_data#>>'{meta,missing_text_parts}')::integer, 0) > 0
      then (p_data#>>'{meta,missing_text_parts}') || ' source rows have no text. Check the original pages.' end
  where id = w;
  perform public.library_credit(w, p_data->>'author');
  for item in select value from jsonb_array_elements(coalesce(p_data->'parts', '[]')) loop
    insert into public.library_text_parts(work_id, position, body, location_kind, page, block, chapter, verse,
      start_seconds, end_seconds, speaker, meta)
      values (w, (item->>'position')::integer, item->>'body', item->>'location_kind', item->>'page',
        (item->>'block')::integer, (item->>'chapter')::integer, (item->>'verse')::integer,
        (item->>'start_seconds')::numeric, (item->>'end_seconds')::numeric, item->>'speaker', coalesce(item->'meta', '{}'));
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_data->'resources', '[]')) loop
    insert into public.library_resources(work_id, kind, label, url, storage_path, file_hash, media_type, size_bytes)
      values (w, item->>'kind', coalesce(item->>'label', ''), item->>'url', item->>'storage_path',
        item->>'file_hash', item->>'media_type', (item->>'size_bytes')::bigint)
      on conflict (work_id, storage_path) do update set kind = excluded.kind, label = excluded.label,
        file_hash = excluded.file_hash, media_type = excluded.media_type, size_bytes = excluded.size_bytes;
  end loop;
  return w;
end $$;




CREATE OR REPLACE FUNCTION "public"."keep_an_admin"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if public.role_rank(old.role) >= public.role_rank('admin')
     and public.role_rank(new.role) < public.role_rank('admin') then
    perform pg_advisory_xact_lock(hashtext('public.profiles.keep_an_admin'));
    if not exists (
      select 1 from public.profiles
      where public.role_rank(role) >= public.role_rank('admin') and id <> old.id
    ) then
      raise exception 'the last admin cannot be demoted';
    end if;
  end if;
  return new;
end
$$;




CREATE OR REPLACE FUNCTION "public"."library_counts"("p_query" "text" DEFAULT ''::"text") RETURNS TABLE("shelf_id" "uuid", "total" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select c.shelf_id, count(*) from public.library_catalog c
  where coalesce(p_query, '') = '' or c.title ilike '%' || p_query || '%' or c.author ilike '%' || p_query || '%'
  group by c.shelf_id;
$$;




CREATE OR REPLACE FUNCTION "public"."library_credit"("p_work" "uuid", "p_name" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare a uuid; nm text := btrim(coalesce(p_name, ''));
begin
  if nm = '' then
    delete from public.library_work_authors where work_id = p_work;
    return;
  end if;
  select id into a from public.library_authors where slug = public.library_slug(nm);
  if a is null then
    insert into public.library_authors(name, slug) values (nm, public.library_slug(nm)) returning id into a;
  end if;
  delete from public.library_work_authors where work_id = p_work and author_id <> a;
  insert into public.library_work_authors(work_id, author_id, position) values (p_work, a, 0)
    on conflict (work_id, author_id) do update set position = 0;
end $$;




CREATE OR REPLACE FUNCTION "public"."library_credit_line"("p_work" "uuid") RETURNS "text"
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  with credits as (
    select a.name, m.role, row_number() over (order by m.position, a.name) as n
    from public.library_work_authors m
    join public.library_authors a on a.id = m.author_id
    where m.work_id = p_work
  ),
  roles as (
    select role, min(n) as first, array_agg(name order by n) as names
    from credits group by role
  )
  select coalesce(string_agg(
    case when cardinality(names) = 1 then names[1]
      else array_to_string(names[1:cardinality(names) - 1], ', ') || ' and ' || names[cardinality(names)]
    end
    || case when role = 'author' then ''
      else ' (' || initcap(role) || case when cardinality(names) > 1 then 's' else '' end || ')'
    end,
    ', ' order by first), '')
  from roles;
$$;




CREATE OR REPLACE FUNCTION "public"."library_document_allowed"("p_document" "uuid", "p_private" boolean, "p_work" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (
    select 1 from public.ai_documents d join public.library_works w on w.id = d.library_work_id
    where d.id = p_document and d.enabled and w.status = 'published' and w.ai_allowed
      and (w.access = 'public' or (p_private and auth.role() = 'service_role'))
      and (p_work is null or w.id = p_work)
  );
$$;




CREATE OR REPLACE FUNCTION "public"."library_domain_changed"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare changed jsonb;
begin
  if current_setting('ws.load', true) = 'local' then return null; end if;
  if tg_op = 'INSERT' then
    select jsonb_agg(to_jsonb(n)) into changed from new_rows n;
  elsif tg_op = 'DELETE' then
    select jsonb_agg(to_jsonb(o)) into changed from old_rows o;
  else
    select jsonb_agg(r) into changed from (
      (select to_jsonb(n) as r from new_rows n except select to_jsonb(o) from old_rows o)
      union
      (select to_jsonb(o) from old_rows o except select to_jsonb(n) from new_rows n)
    ) x;
  end if;
  if changed is null then return null; end if;
  update public.library_works w set ai_allowed = false, revision = revision + 1,
    attention = 'The Quran material changed. Check it, then allow AI use again.'
  where (tg_table_name in ('quran_verses', 'quran_footnotes', 'quran_chapters') and w.domain_ref->>'kind' = 'chapter'
      and w.domain_ref->>'chapter' in (select r->>'chapter_number' from jsonb_array_elements(changed) r))
    or (tg_table_name = 'quran_document_blocks' and w.domain_ref->>'key' in (select r->>'document' from jsonb_array_elements(changed) r))
    or (tg_table_name = 'quran_documents' and w.domain_ref->>'key' in (select r->>'key' from jsonb_array_elements(changed) r));
  return null;
end
$$;




CREATE OR REPLACE FUNCTION "public"."library_slug"("p_text" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select coalesce(nullif(btrim(regexp_replace(lower(translate(coalesce(p_text, ''),
    'ÁÀÂÄÃÅáàâäãåÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÖÕóòôöõÚÙÛÜúùûüÑñÇçÝýÿŞşĞğİı',
    'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOooooooUUUUuuuuNnCcYyySsGgIi')),
    '[^a-z0-9]+', '-', 'g'), '-'), ''), 'author');
$$;




CREATE OR REPLACE FUNCTION "public"."library_sources_visible"("p_sources" "jsonb") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select not exists (
    select 1 from jsonb_array_elements(p_sources) s
    where s ? 'work' and not exists (
      select 1 from public.library_works w
      where w.id::text = s->>'work' and w.status = 'published' and w.access = 'public' and w.ai_allowed
    )
  );
$$;




CREATE OR REPLACE FUNCTION "public"."library_touch"("p_work" "uuid", "p_revision" integer) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  update public.library_works set revision = revision + 1, updated_at = now()
    where id = p_work and (p_revision is null or revision = p_revision);
  if not found then raise exception 'changed since this editor opened'; end if;
end $$;




CREATE OR REPLACE FUNCTION "public"."library_work_visible"("p_work" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (select 1 from public.library_works w where w.id = p_work
    and w.status = 'published' and w.access = 'public');
$$;




CREATE OR REPLACE FUNCTION "public"."link_contact"("community" "text", "contact" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  insert into public.community_contacts (community_id, contact_id) values (community, contact)
    on conflict do nothing;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."link_location"("community" "text", "location" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  insert into public.community_locations (community_id, location_id) values (community, location)
    on conflict do nothing;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."link_online_contact"("online" "text", "contact" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  insert into public.online_community_contacts (online_id, contact_id) values (online, contact)
    on conflict do nothing;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."my_ai_allowance"() RETURNS "jsonb"
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select jsonb_build_object(
    'messages', a.messages, 'deeper', a.deeper,
    'perMinute', a.per_minute, 'concurrent', a.concurrent,
    'messagesUsed', case when u.day = (now() at time zone 'UTC')::date then u.messages else 0 end,
    'deeperUsed', case when u.day = (now() at time zone 'UTC')::date then u.deeper else 0 end,
    'resetsAt', (((now() at time zone 'UTC')::date + 1)::timestamp at time zone 'UTC'))
  from public.ai_chat_allowance(auth.uid()) a
  left join public.ai_chat_usage u on u.user_id = auth.uid()
  where auth.uid() is not null;
$$;




CREATE OR REPLACE FUNCTION "public"."passage_source"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  new.source_id := (select d.source_id from public.ai_documents d where d.id = new.document_id);
  return new;
end
$$;




CREATE OR REPLACE FUNCTION "public"."quran_chapter_words"("chapter" integer, "only_verse" integer DEFAULT NULL::integer) RETURNS TABLE("verse_number" integer, "arabic" "text"[], "transliterated" "text"[], "glosses" "text"[], "roots" "text"[], "root_gists" "text"[], "root_words" bigint[])
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  with here as (
    select w.verse_number, w.word_index, w.arabic, w.transliterated, w.english,
           nullif(nullif(trim(w.root_word), '-'), '') as root,
           w.meanings
    from public.quran_words w
    where w.chapter_number = chapter
      and (only_verse is null or w.verse_number = only_verse)
  ),
  counts as (
    select w.root_word as root, count(*) as n
    from public.quran_words w
    where w.verse_number > 0
      and w.root_word in (select distinct h.root from here h where h.root is not null)
    group by 1
  )
  select h.verse_number,
         array_agg(h.arabic order by h.word_index),
         array_agg(h.transliterated order by h.word_index),
         array_agg(h.english order by h.word_index),
         array_agg(h.root order by h.word_index),
         -- The first two senses are enough for a glance; the study reads the rest.
         array_agg(
           nullif(left(trim(array_to_string((string_to_array(h.meanings, ';'))[1:2], ';')), 80), '')
           order by h.word_index
         ),
         array_agg(coalesce(c.n, 0) order by h.word_index)
  from here h
  left join counts c on c.root = h.root
  group by h.verse_number
  order by h.verse_number
$$;




COMMENT ON FUNCTION "public"."quran_chapter_words"("chapter" integer, "only_verse" integer) IS 'A sura''s words, one row per verse with the Basmalah as verse 0: parallel arrays of Arabic, transliteration, gloss, root, the root''s first senses, and its word count over the numbered verses.';



CREATE OR REPLACE FUNCTION "public"."quran_root"("root" "text") RETURNS TABLE("form" "text", "spelling" "text", "gloss" "text", "words" bigint, "verses" bigint, "meanings" "text")
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  select public.arabic_form(w.arabic),
         mode() within group (order by w.arabic),
         mode() within group (order by w.english),
         count(*),
         count(distinct w.verse_id),
         max(w.meanings)
  from public.quran_words w
  where w.root_word = root and w.verse_number > 0
  group by 1
  order by 4 desc, 1
$$;




COMMENT ON FUNCTION "public"."quran_root"("root" "text") IS 'A root''s forms over the numbered verses, most used first, with their usual spelling, gloss and counts, and the root''s meanings.';



CREATE OR REPLACE FUNCTION "public"."quran_root_verses"("root" "text", "form" "text" DEFAULT NULL::"text", "translation" "text" DEFAULT 'english'::"text", "skip" integer DEFAULT 0, "max_rows" integer DEFAULT 50) RETURNS TABLE("chapter_number" integer, "verse_number" integer, "word_indexes" integer[], "arabic" "text"[], "glosses" "text"[], "body" "text", "total" bigint)
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'public'
    AS $_$
begin
  if not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'quran_verses'
      and c.column_name = translation and c.data_type = 'text'
      and c.column_name not in ('verse_id', 'arabic', 'arabic_clean', 'transliterated')
  ) then
    raise exception 'unknown translation %', translation;
  end if;
  if skip < 0 or max_rows < 1 or max_rows > 200 then
    return;
  end if;

  return query execute format($q$
    with hits as (
      select w.verse_id,
             array_agg(w.word_index order by w.word_index) as word_indexes,
             array_agg(w.arabic order by w.word_index) as arabic,
             array_agg(w.english order by w.word_index) as glosses
      from public.quran_words w
      where w.root_word = $1 and w.verse_number > 0
        and ($2 is null or public.arabic_form(w.arabic) = $2)
      group by w.verse_id
    ),
    counted as (
      select h.*, count(*) over () as total from hits h
    )
    select t.chapter_number, t.verse_number, c.word_indexes, c.arabic, c.glosses,
           t.%1$I as body, c.total
    from counted c
    join public.quran_verses t on t.verse_id = c.verse_id
    order by t.verse_index
    offset $3
    limit $4
  $q$, translation)
  using root, form, skip, max_rows;
end
$_$;




COMMENT ON FUNCTION "public"."quran_root_verses"("root" "text", "form" "text", "translation" "text", "skip" integer, "max_rows" integer) IS 'The numbered verses using a root, or one form of it, in book order, with the root''s words in each and the verse in one translation.';



CREATE OR REPLACE FUNCTION "public"."record_content_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  old_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  new_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  who uuid := auth.uid();
  label text := nullif(current_setting('ws.actor', true), '');
  role_name text := coalesce(nullif(current_setting('role', true), 'none'), session_user);
  row_key jsonb;
  skipped text[];
  col text;
begin
  if current_setting('ws.audit', true) = 'off' then
    return null;
  end if;

  select jsonb_object_agg(a.attname, coalesce(new_row, old_row) -> a.attname)
  into row_key
  from pg_index i
  join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
  where i.indrelid = tg_relid and i.indisprimary;

  if tg_op <> 'UPDATE' then
    insert into public.content_changes
      (table_name, row_key, operation, old_value, new_value, actor, actor_label, actor_role)
    values (tg_table_name, row_key, lower(tg_op), old_row, new_row, who, label, role_name);
    return null;
  end if;

  -- A generated column and the touch trigger's timestamp follow another change; they are not one.
  select array_agg(attname) || array['updated_at']
  into skipped
  from pg_attribute
  where attrelid = tg_relid and attgenerated <> '';

  for col in select key from jsonb_each(new_row) loop
    if not col = any(skipped) and new_row -> col is distinct from old_row -> col then
      insert into public.content_changes
        (table_name, row_key, operation, column_name, old_value, new_value, actor, actor_label, actor_role)
      values (tg_table_name, row_key, 'update', col, old_row -> col, new_row -> col, who, label, role_name);
    end if;
  end loop;
  return null;
end
$$;




CREATE OR REPLACE FUNCTION "public"."record_role_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  insert into public.role_changes (profile_id, old_role, new_role, actor, actor_label, actor_role)
  values (
    new.id,
    old.role,
    new.role,
    auth.uid(),
    nullif(current_setting('ws.actor', true), ''),
    coalesce(nullif(current_setting('role', true), 'none'), session_user)
  );
  return null;
end
$$;




CREATE OR REPLACE FUNCTION "public"."refuse_content_truncate"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  if current_setting('ws.audit', true) = 'off' then
    return null;
  end if;
  raise exception '% is content, and a truncate leaves nothing in content_changes to restore. Delete the rows instead.', tg_table_name;
end
$$;




CREATE OR REPLACE FUNCTION "public"."remove_community"("id" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('developer') then raise exception 'only a developer removes a community' using errcode = '42501'; end if;
  delete from public.communities c where c.id = remove_community.id;
  if not found then raise exception 'no such community'; end if;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."remove_contact"("id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('developer') then raise exception 'only a developer removes a contact' using errcode = '42501'; end if;
  delete from public.contacts t where t.id = remove_contact.id;
  if not found then raise exception 'no such contact'; end if;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."remove_library_author"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may remove authors'; end if;
  delete from public.library_work_authors where author_id = p_id;
  delete from public.library_authors where id = p_id;
end $$;




CREATE OR REPLACE FUNCTION "public"."remove_library_part"("p_work" "uuid", "p_revision" integer, "p_position" integer) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may change the Library'; end if;
  perform public.library_touch(p_work, p_revision);
  delete from public.library_text_parts where work_id = p_work and position = p_position;
end $$;




CREATE OR REPLACE FUNCTION "public"."remove_library_resource"("p_work" "uuid", "p_revision" integer, "p_resource" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may change the Library'; end if;
  perform public.library_touch(p_work, p_revision);
  delete from public.library_resources where id = p_resource and work_id = p_work;
end $$;




CREATE OR REPLACE FUNCTION "public"."remove_library_shelf"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may arrange shelves'; end if;
  if exists (select 1 from public.library_works where shelf_id = p_id)
    or exists (select 1 from public.library_shelves where parent_id = p_id) then
    raise exception 'only an empty shelf can be removed';
  end if;
  delete from public.library_shelves where id = p_id;
end $$;




CREATE OR REPLACE FUNCTION "public"."remove_library_topic"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may remove topics'; end if;
  delete from public.library_work_topics where topic_id = p_id;
  delete from public.library_topics where id = p_id;
end $$;




CREATE OR REPLACE FUNCTION "public"."remove_library_work"("p_work" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('developer') then raise exception 'only a developer may remove a work'; end if;
  delete from public.library_text_parts where work_id = p_work;
  delete from public.library_resources where work_id = p_work;
  delete from public.library_work_topics where work_id = p_work;
  delete from public.library_work_authors where work_id = p_work;
  update public.ai_documents set library_work_id = null where library_work_id = p_work;
  delete from public.library_works where id = p_work;
  if not found then raise exception 'no such work'; end if;
end $$;




CREATE OR REPLACE FUNCTION "public"."remove_location"("id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('developer') then raise exception 'only a developer removes a location' using errcode = '42501'; end if;
  delete from public.locations l where l.id = remove_location.id;
  if not found then raise exception 'no such location'; end if;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."remove_online_community"("id" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('developer') then raise exception 'only a developer removes an online community' using errcode = '42501'; end if;
  delete from public.online_communities o where o.id = remove_online_community.id;
  if not found then raise exception 'no such online community'; end if;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."reorder_library_shelves"("p_ids" "uuid"[]) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare i integer;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may arrange shelves'; end if;
  if (select count(*) from (select distinct parent_id from public.library_shelves where id = any(p_ids)) parents) <> 1 then
    raise exception 'an order is of one shelf''s siblings';
  end if;
  for i in 1 .. coalesce(array_length(p_ids, 1), 0) loop
    update public.library_shelves set position = i - 1, revision = revision + 1 where id = p_ids[i];
  end loop;
end $$;




CREATE OR REPLACE FUNCTION "public"."reorder_library_works"("p_shelf" "uuid", "p_ids" "uuid"[], "p_from" integer DEFAULT 0) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare i integer;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may arrange a shelf'; end if;
  if exists (select 1 from unnest(p_ids) id where not exists (select 1 from public.library_works w where w.id = id and w.shelf_id = p_shelf)) then
    raise exception 'an order is of one shelf''s works';
  end if;
  for i in 1 .. coalesce(array_length(p_ids, 1), 0) loop
    update public.library_works set position = p_from + i - 1, updated_at = now() where id = p_ids[i];
  end loop;
end $$;




CREATE OR REPLACE FUNCTION "public"."reorder_online_communities"("ids" "text"[]) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare i integer;
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  for i in 1 .. coalesce(array_length(ids, 1), 0) loop
    update public.online_communities set position = i where id = ids[i];
  end loop;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."replace_library_text"("p_work" "uuid", "p_revision" integer, "p_parts" "jsonb") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare item jsonb; n integer := 0;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may change the Library'; end if;
  perform public.library_touch(p_work, p_revision);
  delete from public.library_text_parts where work_id = p_work;
  for item in select value from jsonb_array_elements(coalesce(p_parts, '[]')) loop
    insert into public.library_text_parts(work_id, position, body, location_kind, page, start_seconds, end_seconds, speaker)
      values (p_work, n, item->>'body', coalesce(item->>'location_kind', 'paragraph'), item->>'page',
        (item->>'start_seconds')::numeric, (item->>'end_seconds')::numeric, item->>'speaker');
    n := n + 1;
  end loop;
  return n;
end $$;




CREATE OR REPLACE FUNCTION "public"."replace_quran_suggestions"("batch" "jsonb", "expected" integer) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  n integer;
begin
  if jsonb_typeof(batch) is distinct from 'array' then
    raise exception 'a batch is a JSON array of cards, got %', coalesce(jsonb_typeof(batch), 'nothing');
  end if;
  if expected is null then
    raise exception 'a batch needs the number of cards it is expected to hold, got null';
  end if;
  if jsonb_array_length(batch) <> expected then
    raise exception 'a batch is exactly % cards, got %', expected, jsonb_array_length(batch);
  end if;
  -- The stack's safeupdate guard wants a clause on every delete; the primary key is never null.
  delete from public.quran_suggestions where slot is not null;
  insert into public.quran_suggestions
    (slot, section, kind, title, note, figure, chapter_number, verse_number, appendix_number, query, position, generated_at)
  select slot, section, kind, title, note, figure, chapter_number, verse_number, appendix_number, query, position, now()
  from jsonb_to_recordset(batch) as r(
    slot text, section text, kind text, title text, note text, figure text,
    chapter_number integer, verse_number integer, appendix_number integer, query text, position integer
  );
  get diagnostics n = row_count;
  if n <> expected then
    raise exception 'inserted % of % cards', n, expected;
  end if;
  return n;
end
$$;




COMMENT ON FUNCTION "public"."replace_quran_suggestions"("batch" "jsonb", "expected" integer) IS 'Replaces every row of quran_suggestions with the batch, atomically. Service role only.';



CREATE OR REPLACE FUNCTION "public"."reserve_ai_chat"("p_subject" "text", "p_user" "uuid" DEFAULT NULL::"uuid", "p_deep" boolean DEFAULT false, "p_request" "uuid" DEFAULT "gen_random_uuid"()) RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  t timestamptz := clock_timestamp();
  d date := (t at time zone 'UTC')::date;
  reset_at timestamptz := ((d + 1)::timestamp at time zone 'UTC');
  a record;
  u public.ai_chat_usage;
  reason text;
  wait_seconds integer;
begin
  select * into a from public.ai_chat_allowance(p_user);
  insert into public.ai_chat_usage(subject, user_id, day, burst_tokens, burst_at)
    values(p_subject, p_user, d, a.per_minute, t) on conflict(subject) do nothing;
  select * into u from public.ai_chat_usage where subject = p_subject for update;
  if u.user_id is distinct from p_user then raise exception 'caller does not match'; end if;
  if u.active_until > t then
    reason := 'busy';
    wait_seconds := least(2, greatest(1, ceil(extract(epoch from u.active_until - t))::integer));
  else
    if u.day <> d then u.messages := 0; u.deeper := 0; end if;
    u.burst_tokens := least(a.per_minute, u.burst_tokens + greatest(0, extract(epoch from t - u.burst_at)) * a.per_minute / 60);
    if u.messages >= a.messages then
      reason := case when p_user is null then 'guest_daily' else 'member_daily' end;
    elsif p_deep and u.deeper >= a.deeper then reason := 'deep_daily';
    elsif u.burst_tokens < 1 then
      reason := 'burst';
      wait_seconds := greatest(1, ceil((1 - u.burst_tokens) * 60 / a.per_minute)::integer);
    end if;
  end if;
  if reason is not null then
    return jsonb_build_object('allowed', false, 'reason', reason,
      'retryAfter', coalesce(wait_seconds, ceil(extract(epoch from reset_at - t))::integer),
      'resetsAt', case when reason in ('guest_daily', 'member_daily', 'deep_daily') then reset_at else null end);
  end if;
  update public.ai_chat_usage set day = d, messages = u.messages + 1,
    deeper = u.deeper + case when p_deep then 1 else 0 end,
    burst_tokens = u.burst_tokens - 1, burst_at = t,
    active_request = p_request, active_deep = p_deep, active_until = t + interval '150 seconds'
    where subject = p_subject;
  -- Guests leave no address behind, and idle guest rows are kept for one week.
  delete from public.ai_chat_usage where user_id is null and day < d - 7;
  return jsonb_build_object('allowed', true);
end;
$$;




CREATE OR REPLACE FUNCTION "public"."reserve_ai_tokens"("p_id" "uuid", "p_tokens" bigint, "p_pool" "text" DEFAULT 'answers'::"text") RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare d date := (clock_timestamp() at time zone 'UTC')::date; used bigint; token_limit bigint;
begin
  if p_tokens < 1 then raise exception 'invalid token allowance'; end if;
  if p_pool not in ('answers', 'overviews') then raise exception 'invalid token pool'; end if;
  insert into public.ai_service_usage(day) values(d) on conflict do nothing;
  select case when p_pool = 'overviews' then overview_tokens else tokens end
    into used from public.ai_service_usage where day = d for update;
  select case when p_pool = 'overviews' then service_overview_tokens else service_tokens end
    into token_limit from public.ai_limit_settings();
  if used + p_tokens > token_limit then return false; end if;
  insert into public.ai_token_reservations(id, day, tokens, pool) values(p_id, d, p_tokens, p_pool);
  if p_pool = 'overviews' then
    update public.ai_service_usage set overview_tokens = overview_tokens + p_tokens where day = d;
  else
    update public.ai_service_usage set tokens = tokens + p_tokens where day = d;
  end if;
  delete from public.ai_service_usage where day < d - 30;
  return true;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."reset_ai_allowances"("p_user" "uuid" DEFAULT NULL::"uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare affected integer;
begin
  if not public.has_role('developer') then raise exception 'only a developer resets AI allowances' using errcode = '42501'; end if;
  if p_user is not null and not exists(select 1 from auth.users where id = p_user) then
    raise exception 'no such account';
  end if;
  update public.ai_chat_usage set
    messages = case when active_until > now() then 1 else 0 end,
    deeper = case when active_until > now() and active_deep then 1 else 0 end,
    active_request = case when active_until > now() then active_request else null end,
    active_until = case when active_until > now() then active_until else null end,
    active_deep = coalesce(active_until > now() and active_deep, false)
  where p_user is null or user_id = p_user;
  get diagnostics affected = row_count;
  delete from public.ai_overview_usage where p_user is null or subject = 'user:' || p_user::text;
  insert into public.ai_allowance_resets(actor, target, everyone, affected)
    values(auth.uid(), p_user, p_user is null, affected);
  return affected;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."return_ai_service_allowance"("p_allowance" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $_$
declare d date := (clock_timestamp() at time zone 'UTC')::date;
begin
  if p_allowance not in ('answers', 'overviews', 'searches') then
    raise exception 'invalid service allowance';
  end if;
  execute format('update public.ai_service_usage set %I = greatest(0, %I - 1) where day = $1',
    p_allowance, p_allowance) using d;
end;
$_$;




CREATE OR REPLACE FUNCTION "public"."role_rank"("r" "public"."app_role") RETURNS integer
    LANGUAGE "sql" IMMUTABLE
    AS $$
  select array_position(enum_range(null::public.app_role), r);
$$;




CREATE OR REPLACE FUNCTION "public"."save_ai_limits"("p_patch" "jsonb") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare l public.ai_limits; current_limits record;
begin
  if not public.has_role('developer') then raise exception 'only a developer changes AI limits' using errcode = '42501'; end if;
  if jsonb_typeof(p_patch) <> 'object' or exists (
    select 1 from jsonb_object_keys(p_patch) k where k not in ('guest_messages', 'member_messages',
      'member_deeper', 'guest_per_minute', 'member_per_minute', 'service_answers', 'service_tokens',
      'guest_overviews', 'service_searches', 'service_overview_tokens')) then
    raise exception 'invalid limit settings';
  end if;
  -- Serialize saves, including the first one, so separate edits never overwrite one another.
  perform pg_advisory_xact_lock(8273641);
  select * into current_limits from public.ai_limit_settings();
  select * into l from jsonb_populate_record(null::public.ai_limits,
    to_jsonb(current_limits) || p_patch || jsonb_build_object('id', 'default', 'updated_at', now()));
  insert into public.ai_limits select l.* on conflict(id) do update set
    guest_messages = excluded.guest_messages, member_messages = excluded.member_messages,
    member_deeper = excluded.member_deeper, guest_per_minute = excluded.guest_per_minute,
    member_per_minute = excluded.member_per_minute, service_answers = excluded.service_answers,
    service_tokens = excluded.service_tokens, guest_overviews = excluded.guest_overviews,
    service_searches = excluded.service_searches,
    service_overview_tokens = excluded.service_overview_tokens;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."save_community"("id" "text", "patch" "jsonb", "fresh" boolean DEFAULT false) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  keys text[] := array['name', 'description', 'address', 'locality', 'region', 'country', 'latitude', 'longitude', 'place_id', 'time_zone', 'position', 'area', 'image_url'];
  k text;
  present boolean;
begin
  if patch is null or jsonb_typeof(patch) <> 'object' then raise exception 'the patch is an object'; end if;
  select exists (select 1 from public.communities c where c.id = save_community.id) into present;
  if present and fresh then raise exception 'that id is taken' using errcode = '23505'; end if;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(patch) loop
    if not (k = any(keys) or k = 'published') then raise exception 'no such field: %', k; end if;
  end loop;
  if not present then
    insert into public.communities (id, name) values (id, coalesce(patch->>'name', id));
  end if;
  update public.communities c set
    name = case when patch ? 'name' then left(btrim(patch->>'name'), 80) else c.name end,
    description = case when patch ? 'description' then left(btrim(coalesce(patch->>'description', '')), 1000) else c.description end,
    address = case when patch ? 'address' then left(btrim(coalesce(patch->>'address', '')), 200) else c.address end,
    locality = case when patch ? 'locality' then left(btrim(coalesce(patch->>'locality', '')), 80) else c.locality end,
    region = case when patch ? 'region' then left(btrim(coalesce(patch->>'region', '')), 80) else c.region end,
    country = case when patch ? 'country' then left(btrim(coalesce(patch->>'country', '')), 2) else c.country end,
    latitude = case when patch ? 'latitude' then (patch->>'latitude')::double precision else c.latitude end,
    longitude = case when patch ? 'longitude' then (patch->>'longitude')::double precision else c.longitude end,
    place_id = case when patch ? 'place_id' then left(coalesce(patch->>'place_id', ''), 200) else c.place_id end,
    time_zone = case when patch ? 'time_zone' then left(coalesce(patch->>'time_zone', ''), 60) else c.time_zone end,
    position = case when patch ? 'position' then (patch->>'position')::integer else c.position end,
    area = case when patch ? 'area' then coalesce(patch->>'area', '') else c.area end,
    image_url = case when patch ? 'image_url' then left(btrim(coalesce(patch->>'image_url', '')), 500) else c.image_url end,
    published = case when patch ? 'published' then (patch->>'published')::boolean else c.published end
  where c.id = save_community.id;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."save_contact"("community" "text", "patch" "jsonb", "id" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  keys text[] := array['name', 'phone', 'email', 'instagram', 'discord'];
  k text;
  out_id uuid := id;
begin
  if patch is null or jsonb_typeof(patch) <> 'object' then raise exception 'the patch is an object'; end if;
  for k in select jsonb_object_keys(patch) loop
    if not (k = any(keys)) then raise exception 'no such field: %', k; end if;
  end loop;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  if out_id is null then
    if community is null then raise exception 'a new contact is a community''s'; end if;
    insert into public.contacts (name) values (left(btrim(coalesce(patch->>'name', '')), 80))
      returning contacts.id into out_id;
    insert into public.community_contacts (community_id, contact_id) values (community, out_id);
  end if;
  update public.contacts t set
    name = case when patch ? 'name' then left(btrim(patch->>'name'), 80) else t.name end,
    phone = case when patch ? 'phone' then nullif(left(btrim(coalesce(patch->>'phone', '')), 40), '') else t.phone end,
    email = case when patch ? 'email' then nullif(left(btrim(coalesce(patch->>'email', '')), 120), '') else t.email end,
    instagram = case when patch ? 'instagram' then nullif(left(btrim(coalesce(patch->>'instagram', '')), 60), '') else t.instagram end,
    discord = case when patch ? 'discord' then nullif(left(btrim(coalesce(patch->>'discord', '')), 60), '') else t.discord end
  where t.id = out_id;
  if not found then raise exception 'no such contact'; end if;
  return out_id;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."save_library_author"("p_id" "uuid", "p_revision" integer, "p_name" "text", "p_slug" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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




CREATE OR REPLACE FUNCTION "public"."save_library_part"("p_work" "uuid", "p_revision" integer, "p_position" integer, "p_data" "jsonb") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare at integer := p_position;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may change the Library'; end if;
  if exists (select 1 from public.library_works where id = p_work and domain_ref is not null) then
    raise exception 'edit this material in its domain reader';
  end if;
  perform public.library_touch(p_work, p_revision);
  if at < 0 then
    select coalesce(max(position) + 1, 0) into at from public.library_text_parts where work_id = p_work;
  end if;
  insert into public.library_text_parts(work_id, position, body, location_kind, page, start_seconds, end_seconds, speaker)
    values (p_work, at, p_data->>'body', coalesce(p_data->>'location_kind', 'paragraph'), p_data->>'page',
      (p_data->>'start_seconds')::numeric, (p_data->>'end_seconds')::numeric, p_data->>'speaker')
    on conflict (work_id, position) do update set body = excluded.body, location_kind = excluded.location_kind,
      page = excluded.page, start_seconds = excluded.start_seconds, end_seconds = excluded.end_seconds,
      speaker = excluded.speaker;
  return at;
end $$;




CREATE OR REPLACE FUNCTION "public"."save_library_shelf"("p_id" "uuid", "p_revision" integer, "p_data" "jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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




CREATE OR REPLACE FUNCTION "public"."save_library_topic"("p_id" "uuid", "p_revision" integer, "p_title" "text", "p_slug" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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




CREATE OR REPLACE FUNCTION "public"."save_library_work"("p_work" "uuid", "p_revision" integer, "p_data" "jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare w uuid := p_work; connector text;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may change the Library'; end if;
  if w is null then
    select id into connector from public.ai_sources where kind = case p_data->>'format'
        when 'book' then 'books' when 'recording' then 'recordings' when 'newsletter' then 'newsletters'
        when 'article' then 'blog' else 'files' end order by id limit 1;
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




CREATE OR REPLACE FUNCTION "public"."save_location"("community" "text", "patch" "jsonb", "id" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  keys text[] := array['name', 'address', 'latitude', 'longitude', 'place_id', 'notes'];
  k text;
  out_id uuid := id;
begin
  if patch is null or jsonb_typeof(patch) <> 'object' then raise exception 'the patch is an object'; end if;
  for k in select jsonb_object_keys(patch) loop
    if not (k = any(keys)) then raise exception 'no such field: %', k; end if;
  end loop;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  if out_id is null then
    if community is null then raise exception 'a new location is a community''s'; end if;
    insert into public.locations (name) values (left(btrim(coalesce(patch->>'name', '')), 120))
      returning locations.id into out_id;
    insert into public.community_locations (community_id, location_id) values (community, out_id);
  end if;
  update public.locations l set
    name = case when patch ? 'name' then left(btrim(patch->>'name'), 120) else l.name end,
    address = case when patch ? 'address' then left(btrim(coalesce(patch->>'address', '')), 200) else l.address end,
    latitude = case when patch ? 'latitude' then (patch->>'latitude')::double precision else l.latitude end,
    longitude = case when patch ? 'longitude' then (patch->>'longitude')::double precision else l.longitude end,
    place_id = case when patch ? 'place_id' then left(coalesce(patch->>'place_id', ''), 200) else l.place_id end,
    notes = case when patch ? 'notes' then left(btrim(coalesce(patch->>'notes', '')), 500) else l.notes end
  where l.id = out_id;
  if not found then raise exception 'no such location'; end if;
  return out_id;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."save_meetup"("community" "text", "patch" "jsonb", "id" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  keys text[] := array['location_id', 'weekday', 'starts_at', 'ends_at', 'notes'];
  k text;
  out_id uuid := id;
begin
  if patch is null or jsonb_typeof(patch) <> 'object' then raise exception 'the patch is an object'; end if;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(patch) loop
    if not (k = any(keys)) then raise exception 'no such field: %', k; end if;
  end loop;
  if patch ? 'location_id' and nullif(patch->>'location_id', '') is not null and not exists (
    select 1 from public.community_locations cl
    where cl.community_id = community and cl.location_id = (patch->>'location_id')::uuid
  ) then
    raise exception 'the location is not the community''s';
  end if;
  if out_id is null then
    insert into public.community_meetups (community_id) values (community) returning community_meetups.id into out_id;
  end if;
  update public.community_meetups m set
    location_id = case when patch ? 'location_id' then nullif(patch->>'location_id', '')::uuid else m.location_id end,
    weekday = case when patch ? 'weekday' then (patch->>'weekday')::smallint else m.weekday end,
    starts_at = case when patch ? 'starts_at' then (patch->>'starts_at')::time else m.starts_at end,
    ends_at = case when patch ? 'ends_at' then nullif(patch->>'ends_at', '')::time else m.ends_at end,
    notes = case when patch ? 'notes' then left(btrim(coalesce(patch->>'notes', '')), 500) else m.notes end
  where m.id = out_id and m.community_id = community;
  if not found then raise exception 'no such meetup'; end if;
  return out_id;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."save_online_community"("id" "text", "patch" "jsonb", "fresh" boolean DEFAULT false) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  keys text[] := array['name', 'platform', 'url', 'language', 'description', 'members', 'community_id', 'access'];
  k text;
  present boolean;
begin
  if patch is null or jsonb_typeof(patch) <> 'object' then raise exception 'the patch is an object'; end if;
  select exists (select 1 from public.online_communities o where o.id = save_online_community.id) into present;
  if present and fresh then raise exception 'that id is taken' using errcode = '23505'; end if;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(patch) loop
    if not (k = any(keys) or k = 'published') then raise exception 'no such field: %', k; end if;
  end loop;
  if not present then
    insert into public.online_communities (id, name, platform, url)
    values (id, left(btrim(coalesce(patch->>'name', id)), 80), coalesce(patch->>'platform', 'discord'), coalesce(patch->>'url', 'https://'));
  end if;
  update public.online_communities o set
    name = case when patch ? 'name' then left(btrim(patch->>'name'), 80) else o.name end,
    platform = case when patch ? 'platform' then patch->>'platform' else o.platform end,
    url = case when patch ? 'url' then left(btrim(patch->>'url'), 300) else o.url end,
    language = case when patch ? 'language' then left(btrim(coalesce(patch->>'language', 'en')), 8) else o.language end,
    description = case when patch ? 'description' then left(btrim(coalesce(patch->>'description', '')), 500) else o.description end,
    members = case when patch ? 'members' then nullif(patch->>'members', '')::integer else o.members end,
    community_id = case when patch ? 'community_id' then nullif(patch->>'community_id', '') else o.community_id end,
    access = case when patch ? 'access' then patch->>'access' else o.access end,
    published = case when patch ? 'published' then (patch->>'published')::boolean else o.published end
  where o.id = save_online_community.id;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."save_online_contact"("online" "text", "patch" "jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare out_id uuid;
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  insert into public.contacts (name) values (left(btrim(coalesce(patch->>'name', '')), 80))
    returning contacts.id into out_id;
  insert into public.online_community_contacts (online_id, contact_id) values (online, out_id);
  return out_id;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."search_ai_library"("query" "text", "query_embedding" "extensions"."vector" DEFAULT NULL::"extensions"."vector", "match_count" integer DEFAULT 8, "only_sources" "text"[] DEFAULT NULL::"text"[], "include_private" boolean DEFAULT false, "only_work" "uuid" DEFAULT NULL::"uuid", "only_sections" "text"[] DEFAULT NULL::"text"[]) RETURNS TABLE("passage_id" "uuid", "source_id" "text", "source_kind" "text", "source_public" boolean, "document_key" "text", "document_title" "text", "document_url" "text", "document_meta" "jsonb", "locator" "text", "body" "text", "meta" "jsonb", "score" double precision, "section_slug" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions'
    SET "hnsw.ef_search" TO '100'
    SET "hnsw.iterative_scan" TO 'strict_order'
    AS $$
  with eligible as (
    select s.id, s.kind
    from public.ai_sources s
    where s.enabled
      and (only_sources is null or s.id = any(only_sources))
  ),
  words as (
    select websearch_to_tsquery('english', coalesce(query, '')) as q
  ),
  in_section as (
    select d.id as document_id, coalesce(p.slug, s.slug) as section,
      (s.ai_enabled and coalesce(p.ai_enabled, true)) as answers,
      coalesce(s.ai_weight, p.ai_weight, 1)::double precision as weight
    from public.ai_documents d
    join public.library_works w on w.id = d.library_work_id
    join public.library_shelves s on s.id = w.shelf_id
    left join public.library_shelves p on p.id = s.parent_id
  ),
  by_meaning as (
    select p.id, row_number() over (order by p.embedding <=> query_embedding) as rank
    from public.ai_passages p
    where query_embedding is not null and p.embedding is not null
      and p.source_id = any(array(select id from eligible))
      and p.document_id in (select document_id from in_section where answers and (only_sections is null or section = any(only_sections)))
      and public.library_document_allowed(p.document_id,include_private,only_work)
    order by p.embedding <=> query_embedding
    limit 60
  ),
  by_words as (
    select p.id, row_number() over (order by ts_rank_cd(p.search, w.q) desc) as rank
    from public.ai_passages p
    cross join words w
    where numnode(w.q) > 0 and p.search @@ w.q
      and p.source_id = any(array(select id from eligible))
      and p.document_id in (select document_id from in_section where answers and (only_sections is null or section = any(only_sections)))
      and public.library_document_allowed(p.document_id,include_private,only_work)
    order by ts_rank_cd(p.search, w.q) desc
    limit 60
  ),
  fused as (
    select coalesce(m.id, k.id) as id,
      coalesce(1.0 / (60 + m.rank), 0) + coalesce(1.0 / (60 + k.rank), 0) as rrf
    from by_meaning m
    full outer join by_words k on k.id = m.id
  ),
  ranked as (
    select p.id as passage_id, e.id as source_id, e.kind as source_kind,
      (select access = 'public' from public.library_works where id = d.library_work_id) as source_public, d.key as document_key,
      d.title as document_title, d.url as document_url, d.meta as document_meta, p.locator,
      p.body, p.meta, (f.rrf * i.weight * p.quality)::double precision as score,
      row_number() over (partition by d.id order by f.rrf * p.quality desc) as in_document,
      i.section as section_slug
    from fused f
    join public.ai_passages p on p.id = f.id
    join public.ai_documents d on d.id = p.document_id and d.enabled
    join eligible e on e.id = d.source_id
    join in_section i on i.document_id = d.id
  )
  select passage_id, source_id, source_kind, source_public, document_key, document_title, document_url,
    document_meta, locator, body, meta, score, section_slug
  from ranked
  where in_document <= 2
  order by score desc
  limit greatest(1, least(match_count, 50));
$$;




COMMENT ON FUNCTION "public"."search_ai_library"("query" "text", "query_embedding" "extensions"."vector", "match_count" integer, "only_sources" "text"[], "include_private" boolean, "only_work" "uuid", "only_sections" "text"[]) IS 'Hybrid search over the AI library: meaning and words fused by rank, narrowed to the Library''s sections, weighted by shelf.';



CREATE OR REPLACE FUNCTION "public"."search_fold"("t" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    AS $$
  select lower(translate(t, U&'\2018\2019\201C\201D\0130\0131', '''''""ii'))
$$;




CREATE OR REPLACE FUNCTION "public"."search_library"("query" "text", "query_embedding" "extensions"."vector" DEFAULT NULL::"extensions"."vector", "only_sources" "text"[] DEFAULT NULL::"text"[], "per_source" integer DEFAULT 3, "places" integer DEFAULT 3, "only_work" "uuid" DEFAULT NULL::"uuid", "only_sections" "text"[] DEFAULT NULL::"text"[]) RETURNS TABLE("source_id" "text", "source_kind" "text", "document_key" "text", "document_title" "text", "document_url" "text", "document_meta" "jsonb", "score" double precision, "places" "jsonb", "section_slug" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions'
    SET "hnsw.ef_search" TO '100'
    SET "hnsw.iterative_scan" TO 'strict_order'
    AS $$
  with asked as (
    select websearch_to_tsquery('english', left(coalesce(query, ''), 200)) as q
  ),
  params as (
    select
      greatest(1, least(per_source, 50)) as each_source,
      greatest(1, least(places, 5)) as each_document,
      -- Enough candidates for the documents asked for, since several passages make one document.
      greatest(40, least(per_source, 50) * 4) as pool,
      a.q as q_all,
      -- Any of the words the reader wants: the query without what it excludes (querytree drops a
      -- negated branch, and answers T when nothing indexable is left), its ands turned to ors.
      case when querytree(a.q) not in ('', 'T')
        then replace(querytree(a.q), ' & ', ' | ')::tsquery end as q_any,
      -- What the reader excludes ("-anger", "-"two words""), any of which rules a passage out.
      (
        select string_agg(m[1], ' | ')::tsquery
        from regexp_matches(a.q::text, '!\s*(''(?:[^'']|'''')+''|\([^)]*\))', 'g') as m
      ) as q_not
    from asked a
  ),
  -- Where each document sits in the Library: its work's section (the shelf's parent, or the
  -- shelf itself), which is what a scope narrows to; a document without a work has no section.
  -- Where each document sits in the Library: its work's section (the shelf's parent, or the
  -- shelf itself), which is what a scope narrows to; whether its shelf and section are in
  -- answers; and how much its shelf counts (its own weight, else its section's, else even).
  in_section as materialized (
    select d.id as document_id, coalesce(p.slug, s.slug) as section,
      (s.ai_enabled and coalesce(p.ai_enabled, true)) as answers,
      coalesce(s.ai_weight, p.ai_weight, 1)::double precision as weight
    from public.ai_documents d
    join public.library_works w on w.id = d.library_work_id
    join public.library_shelves s on s.id = w.shelf_id
    left join public.library_shelves p on p.id = s.parent_id
  ),
  eligible as (
    select s.id, s.kind
    from public.ai_sources s
    where s.enabled
      and (only_sources is null or s.id = any(only_sources))
  ),
  -- Each source finds its own candidates, the nearest by meaning and the best by words, so every
  -- set under Everything has its own. They are then scored on what they are, not on where they
  -- stood among their own source's: a rank says nothing across sources, and made the best few of
  -- a few hundred appendix passages the equals of the best few of six thousand verses.
  candidates as materialized (
    select e.id as source_id, e.kind, c.id as passage_id
    from eligible e
    cross join params x
    cross join lateral (
      (
        select p.id
        from public.ai_passages p
        where p.source_id = e.id and query_embedding is not null and p.embedding is not null
          and (x.q_not is null or not p.search @@ x.q_not)
          and p.document_id in (select document_id from in_section where answers and (only_sections is null or section = any(only_sections)))
          and public.library_document_allowed(p.document_id,false,only_work)
        order by p.embedding <=> query_embedding
        limit x.pool
      )
      union
      (
        select p.id
        from public.ai_passages p
        where p.source_id = e.id and x.q_any is not null and p.search @@ x.q_any
          and (x.q_not is null or not p.search @@ x.q_not)
          and p.document_id in (select document_id from in_section where answers and (only_sections is null or section = any(only_sections)))
          and public.library_document_allowed(p.document_id,false,only_work)
        order by (p.search @@ x.q_all) desc, ts_rank_cd(p.search, x.q_any) desc
        limit x.pool
      )
    ) c
  ),
  -- A passage's relevance: how near it is in meaning (cosine similarity, the same measure in every
  -- source), a quarter of how strongly it holds the words (ts_rank_cd scaled to 0 to 1), and a
  -- little more for holding every word asked for; then its shelf's weight and its own quality.
  scored as (
    select c.source_id, c.kind, p.id, p.document_id, p.position, p.locator, p.body, p.meta,
      (
        (
          case when query_embedding is not null and p.embedding is not null
            then 1 - (p.embedding <=> query_embedding) else 0 end
          + case when x.q_any is not null
            then 0.25 * ts_rank_cd(p.search, x.q_any, 32) else 0 end
          + case when x.q_any is not null and p.search @@ x.q_all then 0.05 else 0 end
        ) * i.weight * p.quality
      )::double precision as score,
      case when c.kind = 'quran' then 'p' || p.id else 'd' || p.document_id end as hit
    from candidates c
    cross join params x
    join public.ai_passages p on p.id = c.passage_id
    join public.ai_documents d on d.id = p.document_id and d.enabled
    join in_section i on i.document_id = d.id
  ),
  ranked_places as (
    select s.*, row_number() over (partition by s.hit order by s.score desc) as in_hit
    from scored s
  ),
  -- A document is as good as its best place, and a little better for a second.
  hits as (
    select r.source_id, r.kind, r.hit, (array_agg(r.document_id))[1] as document_id,
      max(r.score) + 0.1 * coalesce(max(r.score) filter (where r.in_hit = 2), 0) as score
    from ranked_places r
    group by r.source_id, r.kind, r.hit
  ),
  top as (
    select h.*, row_number() over (partition by h.source_id order by h.score desc) as in_source
    from hits h
  )
  select t.source_id, t.kind, d.key, d.title, d.url, d.meta, t.score,
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id, 'locator', r.locator, 'meta', r.meta, 'text', w.text,
          -- Where the window starts in the passage, in characters (0 when it is not found), so a
          -- link can land on the block that holds it.
          'at', greatest(0, strpos(r.body, left(g.plain, 40)) - 1)
        )
        order by r.position
      )
      from ranked_places r
      -- The words the reader wants are marked, never one they excluded. With none (a query of
      -- exclusions or of common words alone), the passage's opening words.
      cross join lateral (
        select case when x.q_any is null
          then substring(r.body from '^\S+(?:\s+\S+){0,44}')
          else ts_headline(
            'english', r.body, x.q_any,
            'StartSel=' || chr(10214) || ', StopSel=' || chr(10215)
              || ', MaxWords=45, MinWords=20, ShortWord=2, MaxFragments=1'
          )
        end as h
      ) f
      cross join lateral (
        select translate(f.h, chr(10214) || chr(10215), '') as plain
      ) g
      -- A verse's passage is its text, then "Footnote:" and the note, which has another author. A
      -- window that starts in the note, past where the passage says so, says so itself.
      cross join lateral (
        select case when r.kind = 'quran'
          and strpos(r.body, ' Footnote: ') > 0
          and strpos(r.body, left(g.plain, 40)) - 1 > strpos(r.body, ' Footnote: ')
          then 'Footnote: ' else '' end as label
      ) n
      -- A window cut from inside the passage says so at the edge it was cut.
      cross join lateral (
        select
          n.label
          || case when left(r.body, 24) <> left(g.plain, 24) then '... ' else '' end
          || f.h
          || case when right(r.body, 24) <> right(g.plain, 24) then ' ...' else '' end as text
      ) w
      where r.hit = t.hit and r.in_hit <= x.each_document
    ) as places,
    (select i.section from in_section i where i.document_id = d.id) as section_slug
  from top t
  join public.ai_documents d on d.id = t.document_id
  cross join params x
  where t.in_source <= x.each_source
  order by t.score desc;
$$;




COMMENT ON FUNCTION "public"."search_library"("query" "text", "query_embedding" "extensions"."vector", "only_sources" "text"[], "per_source" integer, "places" integer, "only_work" "uuid", "only_sections" "text"[]) IS 'The reader''s search: each source''s best documents by relevance, narrowed to the Library''s sections, weighted by shelf.';



CREATE OR REPLACE FUNCTION "public"."search_quran"("words" "text"[], "phrase" "text", "translation" "text", "segment" "text", "only_chapter" integer DEFAULT NULL::integer, "max_rows" integer DEFAULT 100) RETURNS TABLE("chapter_number" integer, "verse_number" integer, "body" "text", "score" integer, "total" bigint)
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'public'
    AS $_$
declare
  tbl text;
begin
  tbl := case segment
    when 'verses' then 'quran_verses'
    when 'subtitles' then 'quran_subtitles'
    when 'footnotes' then 'quran_footnotes'
  end;
  if tbl is null then
    raise exception 'unknown segment %', segment;
  end if;
  if not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = tbl and c.column_name = translation
      and c.data_type = 'text'
  ) then
    raise exception 'unknown translation %', translation;
  end if;
  words := words[1:12];
  if not exists (select 1 from unnest(words) as w where length(w) > 0) then
    return;
  end if;
  max_rows := greatest(1, least(max_rows, 500));

  -- core is the word without the punctuation around it, which a whole-word match cannot start
  -- or end on; inside the pattern every character but a letter or digit is escaped. offset 0
  -- keeps the folded text a column, computed once a row, rather than an expression the planner
  -- copies into the filter and the score.
  return query execute format($q$
    with wanted as (
      select f.w,
             replace(replace(replace(f.w, '\', '\\'), '%%', '\%%'), '_', '\_') as pattern,
             regexp_replace(f.w, '^[^[:alnum:]]+|[^[:alnum:]]+$', '', 'g') as core
      from unnest($1) as u(w)
      cross join lateral (select public.search_fold(u.w) as w) as f
      where length(u.w) > 0
    ),
    matched as (
      select t.chapter_number, t.verse_number, t.%1$I as body, f.l
      from public.%2$I as t
      cross join lateral (select public.search_fold(t.%1$I) as l offset 0) as f
      where ($3 is null or t.chapter_number = $3)
        and not exists (select 1 from wanted where f.l not like '%%' || wanted.pattern || '%%')
    ),
    scored as (
      select m.chapter_number, m.verse_number, m.body,
        (case when m.l like '%%' || replace(replace(replace(public.search_fold($2), '\', '\\'), '%%', '\%%'), '_', '\_') || '%%' then 100 else 0 end)
        + 10 * (
          select coalesce(sum(regexp_count(m.l, '\m' || regexp_replace(wanted.core, '([^[:alnum:]])', '\\\1', 'g') || '\M')), 0)
          from wanted
          where length(wanted.core) > 1
        ) as score,
        count(*) over () as total
      from matched m
    )
    select s.chapter_number, s.verse_number, s.body, s.score::integer, s.total
    from scored s
    order by s.score desc, s.chapter_number, s.verse_number
    limit $4
  $q$, translation, tbl)
  using words, phrase, only_chapter, max_rows;
end
$_$;




COMMENT ON FUNCTION "public"."search_quran"("words" "text"[], "phrase" "text", "translation" "text", "segment" "text", "only_chapter" integer, "max_rows" integer) IS 'Ranked keyword search over one text table in one translation. Every word must appear; phrase first, then occurrences.';



CREATE OR REPLACE FUNCTION "public"."search_quran_documents"("words" "text"[], "phrase" "text", "max_rows" integer DEFAULT 100) RETURNS TABLE("document" "text", "appendix_number" integer, "title" "text", "block" integer, "page" "text", "body" "text", "score" integer, "total" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  with wanted as (
    select public.search_fold(w) as w,
           replace(replace(replace(public.search_fold(w), '\', '\\'), '%', '\%'), '_', '\_') as pattern
    from unnest(words[1:12]) as w
    where length(w) > 0
  ),
  hits as (
    select b.document, b.position, b.page, b.plain as body, public.search_fold(b.plain) as l
    from public.quran_document_blocks b
    where exists (select 1 from wanted)
      and b.plain <> ''
  ),
  matched as (
    select h.* from hits h
    where not exists (select 1 from wanted where h.l not like '%' || wanted.pattern || '%')
  ),
  scored as (
    select h.document, h.position, h.page, h.body,
      (case when h.l like '%' || replace(replace(replace(public.search_fold(phrase), '\', '\\'), '%', '\%'), '_', '\_') || '%' then 100 else 0 end)
      + 10 * (
        select coalesce(sum((length(h.l) - length(replace(h.l, wanted.w, ''))) / length(wanted.w)), 0)
        from wanted
      ) as score,
      count(*) over () as total
    from matched h
  )
  select s.document, d.appendix_number, d.title, s.position, s.page, s.body, s.score::integer, s.total
  from scored s
  join public.quran_documents d on d.key = s.document
  order by d.position, s.position
  limit greatest(1, least(max_rows, 500))
$$;




COMMENT ON FUNCTION "public"."search_quran_documents"("words" "text"[], "phrase" "text", "max_rows" integer) IS 'Keyword search over the introduction and the appendices, block by block, in reading order. Every word must appear.';



CREATE OR REPLACE FUNCTION "public"."set_display_name"("name" "text") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    update public.profiles
      set display_name = left(btrim(coalesce(set_display_name.name, '')), 60)
      where id = auth.uid();
  $$;




COMMENT ON FUNCTION "public"."set_display_name"("name" "text") IS 'Sets the signed-in person''s display name, trimmed and at most 60 characters; empty clears it.';



CREATE OR REPLACE FUNCTION "public"."set_library_ai_preface"("p_work" "uuid", "p_revision" integer, "p_text" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may set the AI preface'; end if;
  perform public.library_touch(p_work, p_revision);
  update public.library_works set ai_preface = btrim(coalesce(p_text, '')) where id = p_work;
end $$;




CREATE OR REPLACE FUNCTION "public"."set_library_author"("p_work" "uuid", "p_author" "uuid", "p_link" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may credit a work'; end if;
  if p_link then
    insert into public.library_work_authors(work_id, author_id, position)
      values (p_work, p_author, (select coalesce(max(position) + 1, 0) from public.library_work_authors where work_id = p_work))
      on conflict do nothing;
  else delete from public.library_work_authors where work_id = p_work and author_id = p_author;
  end if;
end $$;




CREATE OR REPLACE FUNCTION "public"."set_library_author_role"("p_work" "uuid", "p_author" "uuid", "p_role" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may credit a work'; end if;
  update public.library_work_authors set role = p_role where work_id = p_work and author_id = p_author;
  if not found then raise exception 'not credited on this work'; end if;
end $$;




CREATE OR REPLACE FUNCTION "public"."set_library_publication"("p_work" "uuid", "p_revision" integer, "p_status" "text", "p_access" "text", "p_ai_allowed" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare w public.library_works;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may publish'; end if;
  select * into w from public.library_works where id = p_work for update;
  if not found then raise exception 'no such work'; end if;
  if w.ai_allowed is distinct from p_ai_allowed and not public.has_role('admin') then
    raise exception 'only an admin may change AI use';
  end if;
  if p_access = 'staff' and (w.domain_ref is not null or exists (select 1 from public.library_resources
    where work_id = w.id and url ~ '^https://')) then
    raise exception 'external public links cannot be made private';
  end if;
  if p_ai_allowed and w.domain_ref is null and not exists (select 1 from public.library_text_parts where work_id = w.id) then
    raise exception 'text is required for AI use';
  end if;
  perform public.library_touch(w.id, p_revision);
  update public.library_works set status = p_status, access = p_access, ai_allowed = p_ai_allowed,
    attention = case when p_ai_allowed then null else attention end where id = w.id;
end $$;




CREATE OR REPLACE FUNCTION "public"."set_library_shelf_ai"("p_shelf" "uuid", "p_enabled" boolean DEFAULT NULL::boolean, "p_weight" numeric DEFAULT NULL::numeric, "p_inherit" boolean DEFAULT false) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may set what answers'; end if;
  update public.library_shelves set
    ai_enabled = coalesce(p_enabled, ai_enabled),
    ai_weight = case when p_inherit then null else coalesce(p_weight, ai_weight) end,
    revision = revision + 1
    where id = p_shelf;
  if not found then raise exception 'no such shelf'; end if;
end $$;




CREATE OR REPLACE FUNCTION "public"."set_library_topic"("p_work" "uuid", "p_topic" "uuid", "p_link" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may arrange topics'; end if;
  if p_link then insert into public.library_work_topics(work_id, topic_id) values (p_work, p_topic) on conflict do nothing;
  else delete from public.library_work_topics where work_id = p_work and topic_id = p_topic;
  end if;
end $$;




CREATE OR REPLACE FUNCTION "public"."set_member"("target" "uuid", "patch" "jsonb") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  own text[] := array['display_name', 'bio', 'community_id'];
  admin text[] := array['display_name', 'bio', 'community_id', 'role'];
  allowed text[];
  k text;
begin
  if patch is null or jsonb_typeof(patch) <> 'object' then
    raise exception 'the patch is an object';
  end if;
  if public.has_role('admin') then
    allowed := admin;
  elsif target = auth.uid() then
    allowed := own;
  else
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if target is distinct from auth.uid() and public.role_rank(
    (select p.role from public.profiles p where p.id = target)
  ) > public.role_rank(public.viewer_role()) then
    raise exception 'a person above your own role' using errcode = '42501';
  end if;
  for k in select jsonb_object_keys(patch) loop
    if not (k = any(allowed)) then
      raise exception 'no such field: %', k;
    end if;
  end loop;
  if patch ? 'role' and target = auth.uid() then
    raise exception 'an admin cannot change their own role';
  end if;
  update public.profiles
    set display_name = case when patch ? 'display_name'
          then left(btrim(coalesce(patch->>'display_name', '')), 60)
          else display_name end,
        bio = case when patch ? 'bio'
          then left(btrim(coalesce(patch->>'bio', '')), 1000)
          else bio end,
        community_id = case when patch ? 'community_id'
          then nullif(patch->>'community_id', '')
          else community_id end,
        role = case when patch ? 'role'
          then (patch->>'role')::public.app_role
          else role end
    where id = target;
  if not found then
    raise exception 'no such account';
  end if;
end;
$$;




COMMENT ON FUNCTION "public"."set_member"("target" "uuid", "patch" "jsonb") IS 'A person sets their own display_name, title or bio; an admin sets anyone''s, and their role within rank. Runs as the owner; the profiles triggers still hold.';



CREATE OR REPLACE FUNCTION "public"."set_preference"("key" "text", "value" "jsonb") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    insert into public.preferences (user_id, key, value)
    values (auth.uid(), set_preference.key, set_preference.value)
    on conflict (user_id, key) do update
      set value = excluded.value, updated_at = now();
  $$;




COMMENT ON FUNCTION "public"."set_preference"("key" "text", "value" "jsonb") IS 'Sets one of the signed-in person''s settings, making the row if it is missing.';



CREATE OR REPLACE FUNCTION "public"."set_religion"("religion" "text", "affirmed" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if auth.uid() is null then raise exception 'no such account'; end if;
  if not coalesce(affirmed, false) then raise exception 'affirm it first'; end if;
  update public.profiles p set
    religion = set_religion.religion,
    religion_affirmed_at = now(),
    community_id = case when set_religion.religion = 'submitter' then p.community_id end
  where p.id = auth.uid();
end;
$$;




CREATE OR REPLACE FUNCTION "public"."set_role"("target_email" "text", "new_role" "public"."app_role") RETURNS "public"."profiles"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  updated public.profiles;
begin
  update public.profiles set role = new_role
  where lower(email) = lower(target_email)
  returning * into updated;
  if updated.id is null then
    raise exception 'no account has signed in as %', target_email;
  end if;
  return updated;
end
$$;




CREATE OR REPLACE FUNCTION "public"."settle_ai_tokens"("p_id" "uuid", "p_tokens" bigint) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare r public.ai_token_reservations;
begin
  select * into r from public.ai_token_reservations where id = p_id for update;
  if not found or r.settled or p_tokens < 0 then return; end if;
  if r.pool = 'overviews' then
    update public.ai_service_usage set overview_tokens = greatest(0, overview_tokens + p_tokens - r.tokens)
      where day = r.day;
  else
    update public.ai_service_usage set tokens = greatest(0, tokens + p_tokens - r.tokens) where day = r.day;
  end if;
  update public.ai_token_reservations set settled = true where id = p_id;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."short_name"("full_name" "text") RETURNS "text"
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO 'public'
    AS $$
declare
  titles constant text[] := array['dr', 'prof', 'professor', 'mr', 'mrs', 'ms', 'miss', 'mx',
    'imam', 'sheikh', 'shaykh', 'shaikh', 'sheik', 'ustadh', 'ustaz', 'br', 'brother', 'sr',
    'sis', 'sister', 'rev', 'hon'];
  suffixes constant text[] := array['jr', 'sr', 'ii', 'iii', 'iv', 'phd', 'md', 'dds', 'esq'];
  w text[] := array_remove(regexp_split_to_array(btrim(coalesce(full_name, '')), '\s+'), '');
  n integer := coalesce(array_length(w, 1), 0);
  i integer := 1;
  j integer;
  initial text;
begin
  if n = 0 then return ''; end if;
  -- The titles before the given name, keeping one word to be it.
  while i < n and lower(translate(w[i], '.,', '')) = any(titles) loop i := i + 1; end loop;
  -- The family name: the last word that is not a suffix, past the given name.
  j := n;
  while j > i and lower(translate(w[j], '.,', '')) = any(suffixes) loop j := j - 1; end loop;
  initial := case when j > i then upper(left(regexp_replace(w[j], '[^[:alpha:]]', '', 'g'), 1)) end;
  return array_to_string(w[1:i], ' ') || case when initial <> '' then ' ' || initial || '.' else '' end;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."take_ai_overview"("p_subject" "text") RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare d date := (clock_timestamp() at time zone 'UTC')::date; used integer; allowance_limit integer;
begin
  select guest_overviews into allowance_limit from public.ai_limit_settings();
  insert into public.ai_overview_usage(subject, day) values(p_subject, d)
    on conflict(subject) do update set overviews = 0, day = d where public.ai_overview_usage.day <> d;
  select overviews into used from public.ai_overview_usage where subject = p_subject for update;
  if used >= allowance_limit then return false; end if;
  update public.ai_overview_usage set overviews = overviews + 1 where subject = p_subject;
  -- Idle rows go after a week, as idle guests' chat rows do.
  delete from public.ai_overview_usage where day < d - 7;
  return true;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."take_ai_service_allowance"("p_allowance" "text") RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $_$
declare d date := (clock_timestamp() at time zone 'UTC')::date; used integer; allowance_limit integer;
begin
  if p_allowance not in ('answers', 'overviews', 'searches') then
    raise exception 'invalid service allowance';
  end if;
  insert into public.ai_service_usage(day) values(d) on conflict do nothing;
  perform 1 from public.ai_service_usage where day = d for update;
  execute format('select %I from public.ai_service_usage where day = $1', p_allowance) into used using d;
  select case when p_allowance = 'searches' then service_searches else service_answers end
    into allowance_limit from public.ai_limit_settings();
  if used >= allowance_limit then return false; end if;
  execute format('update public.ai_service_usage set %I = %I + 1 where day = $1', p_allowance, p_allowance) using d;
  return true;
end;
$_$;




CREATE OR REPLACE FUNCTION "public"."team"() RETURNS TABLE("id" "uuid", "name" "text", "avatar_url" "text", "bio" "text", "role" "public"."app_role", "community_id" "text", "created_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    select p.id, public.account_name(p), p.avatar_url, p.bio, p.role, p.community_id,
      p.created_at
    from public.profiles p
    where public.has_role('contributor') and public.role_rank(p.role) > public.role_rank('member');
  $$;




CREATE OR REPLACE FUNCTION "public"."touch_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at := now();
  return new;
end
$$;




CREATE OR REPLACE FUNCTION "public"."unlink_contact"("community" "text", "contact" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  delete from public.community_contacts cc where cc.community_id = community and cc.contact_id = contact;
  if not found then raise exception 'no such contact'; end if;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."unlink_location"("community" "text", "location" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  delete from public.community_locations cl where cl.community_id = community and cl.location_id = location;
  if not found then raise exception 'no such location'; end if;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."unlink_online_contact"("online" "text", "contact" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  delete from public.online_community_contacts oc where oc.online_id = online and oc.contact_id = contact;
  if not found then raise exception 'no such contact'; end if;
end;
$$;




CREATE OR REPLACE FUNCTION "public"."uuid7"("at" timestamp with time zone DEFAULT "clock_timestamp"()) RETURNS "uuid"
    LANGUAGE "sql"
    SET "search_path" TO 'public'
    AS $$
    select encode(
      set_bit(set_bit(
        overlay(uuid_send(gen_random_uuid())
          placing substring(int8send(floor(extract(epoch from at) * 1000)::bigint) from 3)
          from 1 for 6),
        52, 1), 53, 1),
      'hex')::uuid;
  $$;




COMMENT ON FUNCTION "public"."uuid7"("at" timestamp with time zone) IS 'A time-ordered UUID (version 7): the milliseconds of `at`, then random bits; every table''s key default.';



CREATE OR REPLACE FUNCTION "public"."viewer_role"() RETURNS "public"."app_role"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select role from public.profiles where id = auth.uid();
$$;




CREATE TABLE IF NOT EXISTS "public"."ai_allowance_resets" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "actor" "uuid",
    "target" "uuid",
    "everyone" boolean NOT NULL,
    "affected" integer NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);




CREATE TABLE IF NOT EXISTS "public"."ai_chat_usage" (
    "subject" "text" NOT NULL,
    "user_id" "uuid",
    "day" "date" NOT NULL,
    "messages" integer DEFAULT 0 NOT NULL,
    "deeper" integer DEFAULT 0 NOT NULL,
    "burst_tokens" numeric DEFAULT 0 NOT NULL,
    "burst_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "active_request" "uuid",
    "active_deep" boolean DEFAULT false NOT NULL,
    "active_until" timestamp with time zone,
    CONSTRAINT "ai_chat_usage_check" CHECK ((("deeper" >= 0) AND ("deeper" <= "messages"))),
    CONSTRAINT "ai_chat_usage_check1" CHECK (((("user_id" IS NULL) AND ("subject" ~~ 'guest:%'::"text")) OR (("user_id" IS NOT NULL) AND ("subject" = ('user:'::"text" || ("user_id")::"text"))))),
    CONSTRAINT "ai_chat_usage_messages_check" CHECK (("messages" >= 0))
);




CREATE TABLE IF NOT EXISTS "public"."ai_documents" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "source_id" "text" NOT NULL,
    "key" "text" NOT NULL,
    "title" "text" NOT NULL,
    "url" "text",
    "meta" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "content_hash" "text" NOT NULL,
    "passage_count" integer DEFAULT 0 NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "indexed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_error" "text",
    "last_error_at" timestamp with time zone,
    "library_work_id" "uuid"
);




COMMENT ON TABLE "public"."ai_documents" IS 'One row per indexed document. Written by the indexer; removed when its source no longer has it.';



COMMENT ON COLUMN "public"."ai_documents"."last_error" IS 'Why the last run could not index this document, or null. Cleared by the next run that can.';



COMMENT ON COLUMN "public"."ai_documents"."last_error_at" IS 'When last_error was set.';



CREATE TABLE IF NOT EXISTS "public"."ai_limits" (
    "id" "text" DEFAULT 'default'::"text" NOT NULL,
    "guest_messages" integer DEFAULT 5 NOT NULL,
    "member_messages" integer DEFAULT 30 NOT NULL,
    "member_deeper" integer DEFAULT 5 NOT NULL,
    "guest_per_minute" integer DEFAULT 2 NOT NULL,
    "member_per_minute" integer DEFAULT 5 NOT NULL,
    "service_answers" integer DEFAULT 3000 NOT NULL,
    "service_tokens" bigint DEFAULT 20000000 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "guest_overviews" integer DEFAULT 100 NOT NULL,
    "service_searches" integer DEFAULT 30000 NOT NULL,
    "service_overview_tokens" bigint DEFAULT 8000000 NOT NULL,
    CONSTRAINT "ai_limits_check" CHECK ((("member_deeper" >= 0) AND ("member_deeper" <= "member_messages"))),
    CONSTRAINT "ai_limits_guest_messages_check" CHECK ((("guest_messages" >= 0) AND ("guest_messages" <= 10000))),
    CONSTRAINT "ai_limits_guest_overviews_check" CHECK ((("guest_overviews" >= 0) AND ("guest_overviews" <= 10000))),
    CONSTRAINT "ai_limits_guest_per_minute_check" CHECK ((("guest_per_minute" >= 1) AND ("guest_per_minute" <= 30))),
    CONSTRAINT "ai_limits_id_check" CHECK (("id" = 'default'::"text")),
    CONSTRAINT "ai_limits_member_messages_check" CHECK ((("member_messages" >= 0) AND ("member_messages" <= 10000))),
    CONSTRAINT "ai_limits_member_per_minute_check" CHECK ((("member_per_minute" >= 1) AND ("member_per_minute" <= 30))),
    CONSTRAINT "ai_limits_service_answers_check" CHECK ((("service_answers" >= 0) AND ("service_answers" <= 1000000))),
    CONSTRAINT "ai_limits_service_overview_tokens_check" CHECK ((("service_overview_tokens" >= 0) AND ("service_overview_tokens" <= '10000000000'::bigint))),
    CONSTRAINT "ai_limits_service_searches_check" CHECK ((("service_searches" >= 0) AND ("service_searches" <= 10000000))),
    CONSTRAINT "ai_limits_service_tokens_check" CHECK ((("service_tokens" >= 0) AND ("service_tokens" <= '10000000000'::bigint)))
);




CREATE TABLE IF NOT EXISTS "public"."ai_overview_usage" (
    "subject" "text" NOT NULL,
    "day" "date" NOT NULL,
    "overviews" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "ai_overview_usage_overviews_check" CHECK (("overviews" >= 0)),
    CONSTRAINT "ai_overview_usage_subject_check" CHECK ((("subject" ~~ 'guest:%'::"text") OR ("subject" ~~ 'user:%'::"text")))
);




CREATE TABLE IF NOT EXISTS "public"."ai_passages" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "document_id" "uuid" NOT NULL,
    "position" integer NOT NULL,
    "body" "text" NOT NULL,
    "locator" "text" DEFAULT ''::"text" NOT NULL,
    "meta" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "content_hash" "text" NOT NULL,
    "embedding" "extensions"."vector"(768),
    "embedding_model" "text",
    "search" "tsvector" GENERATED ALWAYS AS ("to_tsvector"('"english"'::"regconfig", "body")) STORED,
    "quality" real DEFAULT 1 NOT NULL,
    "source_id" "text",
    CONSTRAINT "ai_passages_quality_check" CHECK ((("quality" >= (0)::double precision) AND ("quality" <= (1)::double precision)))
);




COMMENT ON TABLE "public"."ai_passages" IS 'Searchable passages with their embeddings. Written by the indexer only.';



COMMENT ON COLUMN "public"."ai_passages"."quality" IS 'Share of the passage''s stretch that is usable text, set by the indexer. Multiplies its search score.';



COMMENT ON COLUMN "public"."ai_passages"."source_id" IS 'The source of the passage''s document, set by a trigger, so a search can filter the vector index without a join.';



CREATE TABLE IF NOT EXISTS "public"."ai_prompts" (
    "id" "text" NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" DEFAULT ''::"text" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "ai_prompts_id_check" CHECK (("id" ~ '^[a-z][a-z0-9-]*$'::"text"))
);




COMMENT ON TABLE "public"."ai_prompts" IS 'The assistant''s prompts, one a use. Content; read by developers, edited by admins. A row missing or empty leaves the code''s default in force.';



CREATE TABLE IF NOT EXISTS "public"."ai_runs" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "started_at" timestamp with time zone NOT NULL,
    "finished_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ok" boolean NOT NULL,
    "sources" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "documents_seen" integer DEFAULT 0 NOT NULL,
    "documents_changed" integer DEFAULT 0 NOT NULL,
    "documents_removed" integer DEFAULT 0 NOT NULL,
    "passages_embedded" integer DEFAULT 0 NOT NULL,
    "error" "text",
    "detail" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "documents_failed" integer DEFAULT 0 NOT NULL
);




COMMENT ON TABLE "public"."ai_runs" IS 'One row per run of the AI indexer: which sources, what changed, and the reasons when it failed.';



COMMENT ON COLUMN "public"."ai_runs"."documents_failed" IS 'How many of the run''s failures (detail) were single documents; the rest stopped a source or the run.';



CREATE TABLE IF NOT EXISTS "public"."ai_service_usage" (
    "day" "date" NOT NULL,
    "answers" integer DEFAULT 0 NOT NULL,
    "overviews" integer DEFAULT 0 NOT NULL,
    "searches" integer DEFAULT 0 NOT NULL,
    "tokens" bigint DEFAULT 0 NOT NULL,
    "overview_tokens" bigint DEFAULT 0 NOT NULL,
    CONSTRAINT "ai_service_usage_overview_tokens_check" CHECK (("overview_tokens" >= 0)),
    CONSTRAINT "ai_service_usage_tokens_check" CHECK (("tokens" >= 0))
);




CREATE OR REPLACE VIEW "public"."ai_source_summary" AS
SELECT
    NULL::"text" AS "id",
    NULL::"text" AS "kind",
    NULL::"text" AS "title",
    NULL::"text" AS "description",
    NULL::boolean AS "enabled",
    NULL::timestamp with time zone AS "updated_at",
    NULL::integer AS "documents",
    NULL::integer AS "documents_off",
    NULL::integer AS "passages",
    NULL::timestamp with time zone AS "last_indexed_at",
    NULL::integer AS "documents_failed";




CREATE TABLE IF NOT EXISTS "public"."ai_sources" (
    "id" "text" NOT NULL,
    "kind" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "settings" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "ai_sources_id_check" CHECK (("id" ~ '^[a-z0-9-]{2,40}$'::"text")),
    CONSTRAINT "ai_sources_kind_check" CHECK (("kind" = ANY (ARRAY['quran'::"text", 'recordings'::"text", 'newsletters'::"text", 'appendices'::"text", 'files'::"text", 'books'::"text", 'blog'::"text"])))
);




COMMENT ON TABLE "public"."ai_sources" IS 'What the AI library indexes. Admins enable, hide, and weight sources; the indexer reads the rest.';



CREATE TABLE IF NOT EXISTS "public"."ai_token_reservations" (
    "id" "uuid" NOT NULL,
    "day" "date" NOT NULL,
    "tokens" bigint NOT NULL,
    "settled" boolean DEFAULT false NOT NULL,
    "pool" "text" DEFAULT 'answers'::"text" NOT NULL,
    CONSTRAINT "ai_token_reservations_pool_check" CHECK (("pool" = ANY (ARRAY['answers'::"text", 'overviews'::"text"]))),
    CONSTRAINT "ai_token_reservations_tokens_check" CHECK (("tokens" >= 0))
);




CREATE TABLE IF NOT EXISTS "public"."artwork_generations" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "prompt_id" "text" NOT NULL,
    "topic" "text" NOT NULL,
    "prompt" "text" NOT NULL,
    "model" "text" NOT NULL,
    "size" "text" NOT NULL,
    "image_url" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "transparent" boolean DEFAULT false NOT NULL,
    "image_path" "text",
    CONSTRAINT "artwork_generations_image_url_check" CHECK ((("image_url" IS NULL) OR ("image_url" ~ '^https?://'::"text")))
);




COMMENT ON TABLE "public"."artwork_generations" IS 'Every Generate image run: the prompt sent and, once kept, the image''s public link. Runtime data; written by the ai service.';



COMMENT ON COLUMN "public"."artwork_generations"."transparent" IS 'Drawn as the subjects alone on a transparent ground, rather than a painting that fills the sheet.';



COMMENT ON COLUMN "public"."artwork_generations"."image_path" IS 'Where the picture is stored in the public artwork bucket, written by the ai service when it draws. The public link is the backend''s /storage/v1/object/public/artwork/ plus this.';



CREATE TABLE IF NOT EXISTS "public"."artwork_prompts" (
    "id" "text" NOT NULL,
    "parent_id" "text",
    "title" "text" NOT NULL,
    "body" "text" DEFAULT ''::"text" NOT NULL,
    "size" "text" DEFAULT '1024x1024'::"text" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "artwork_prompts_check" CHECK (("parent_id" IS DISTINCT FROM "id")),
    CONSTRAINT "artwork_prompts_id_check" CHECK (("id" ~ '^[a-z][a-z0-9-]*$'::"text")),
    CONSTRAINT "artwork_prompts_size_check" CHECK (("size" = ANY (ARRAY['1024x1024'::"text", '1536x1024'::"text", '1024x1536'::"text"])))
);




COMMENT ON TABLE "public"."artwork_prompts" IS 'Prompts for generated artwork: the house prompt and the kinds beneath it. Content; edited by developers.';



CREATE TABLE IF NOT EXISTS "public"."communities" (
    "id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "address" "text" DEFAULT ''::"text" NOT NULL,
    "locality" "text" DEFAULT ''::"text" NOT NULL,
    "region" "text" DEFAULT ''::"text" NOT NULL,
    "country" "text" DEFAULT ''::"text" NOT NULL,
    "latitude" double precision,
    "longitude" double precision,
    "place_id" "text" DEFAULT ''::"text" NOT NULL,
    "time_zone" "text" DEFAULT ''::"text" NOT NULL,
    "published" boolean DEFAULT false NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "area" "text" DEFAULT ''::"text" NOT NULL,
    "image_url" "text" DEFAULT ''::"text" NOT NULL,
    CONSTRAINT "communities_area_check" CHECK (("area" = ANY (ARRAY[''::"text", 'united-states'::"text", 'canada'::"text", 'south-america'::"text", 'europe'::"text", 'middle-east'::"text", 'north-africa'::"text", 'sub-saharan-africa'::"text", 'central-asia'::"text", 'south-asia'::"text", 'east-asia'::"text", 'australia'::"text", 'new-zealand'::"text"]))),
    CONSTRAINT "communities_id_check" CHECK (("id" ~ '^[a-z][a-z0-9]{0,11}$'::"text")),
    CONSTRAINT "communities_image_url_check" CHECK ((("image_url" = ''::"text") OR ("image_url" ~ '^https://[^[:space:]]+$'::"text"))),
    CONSTRAINT "communities_name_check" CHECK (("btrim"("name") <> ''::"text"))
);




COMMENT ON TABLE "public"."communities" IS 'A place where submitters gather, by its short id. Content; edited on the dashboard by developers and the community''s own members.';



COMMENT ON COLUMN "public"."communities"."area" IS 'The division of the world the public page lists it under; named by the code (apps/web/lib/areas.ts).';



COMMENT ON COLUMN "public"."communities"."image_url" IS 'A picture''s address, the backdrop of the community''s tile on the public page; empty leaves the tone.';



CREATE TABLE IF NOT EXISTS "public"."community_contacts" (
    "community_id" "text" NOT NULL,
    "contact_id" "uuid" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL
);




COMMENT ON TABLE "public"."community_contacts" IS 'Which contacts answer for which community.';



CREATE TABLE IF NOT EXISTS "public"."community_locations" (
    "community_id" "text" NOT NULL,
    "location_id" "uuid" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL
);




COMMENT ON TABLE "public"."community_locations" IS 'Which locations a community gathers at.';



CREATE TABLE IF NOT EXISTS "public"."community_meetups" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "community_id" "text" NOT NULL,
    "weekday" smallint DEFAULT 5 NOT NULL,
    "starts_at" time without time zone DEFAULT '13:00:00'::time without time zone NOT NULL,
    "ends_at" time without time zone,
    "notes" "text" DEFAULT ''::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "location_id" "uuid",
    CONSTRAINT "community_meetups_weekday_check" CHECK ((("weekday" >= 0) AND ("weekday" <= 6)))
);




COMMENT ON TABLE "public"."community_meetups" IS 'A community''s regular gathering: the Friday meetup for now, a day of the week and a local time at a venue.';



CREATE TABLE IF NOT EXISTS "public"."contacts" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "name" "text" NOT NULL,
    "phone" "text",
    "email" "text",
    "instagram" "text",
    "discord" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "short_name" "text" GENERATED ALWAYS AS ("public"."short_name"("name")) STORED,
    CONSTRAINT "contacts_email_check" CHECK ((("email" IS NULL) OR (("length"("email") <= 120) AND ("email" ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@.]+$'::"text")))),
    CONSTRAINT "contacts_instagram_check" CHECK ((("instagram" IS NULL) OR ("instagram" ~ '^[A-Za-z0-9._]{1,30}$'::"text"))),
    CONSTRAINT "contacts_name_check" CHECK (("btrim"("name") <> ''::"text")),
    CONSTRAINT "contacts_phone_check" CHECK ((("phone" IS NULL) OR (("length"("phone") <= 32) AND ("phone" ~ '^\+[0-9][0-9 ()-]{5,30}[0-9]$'::"text"))))
);




COMMENT ON TABLE "public"."contacts" IS 'A person to reach, shared across the communities and groups they answer for; shown wherever one of those is published.';



COMMENT ON COLUMN "public"."contacts"."discord" IS 'The person''s Discord username, shown as it is.';



CREATE TABLE IF NOT EXISTS "public"."content_changes" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "table_name" "text" NOT NULL,
    "row_key" "jsonb" NOT NULL,
    "operation" "text" NOT NULL,
    "column_name" "text",
    "old_value" "jsonb",
    "new_value" "jsonb",
    "actor" "uuid",
    "actor_role" "text" NOT NULL,
    "changed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "actor_label" "text",
    CONSTRAINT "content_changes_operation_check" CHECK (("operation" = ANY (ARRAY['insert'::"text", 'update'::"text", 'delete'::"text"])))
);




COMMENT ON TABLE "public"."content_changes" IS 'Every edit to the content tables. Written by record_content_change; read by developers.';



COMMENT ON COLUMN "public"."content_changes"."actor_label" IS 'Who made an edit outside the API, when the session named them in ws.actor (set ws.actor = ''name''). Null otherwise, as from Studio, which signs everyone in as one role.';



CREATE TABLE IF NOT EXISTS "public"."library_authors" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "slug" "text" NOT NULL,
    "name" "text" NOT NULL,
    "revision" integer DEFAULT 1 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "library_authors_name_check" CHECK ((("length"("btrim"("name")) >= 1) AND ("length"("btrim"("name")) <= 500))),
    CONSTRAINT "library_authors_slug_check" CHECK (("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))
);




CREATE TABLE IF NOT EXISTS "public"."library_resources" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "work_id" "uuid" NOT NULL,
    "kind" "text" NOT NULL,
    "label" "text" DEFAULT ''::"text" NOT NULL,
    "url" "text",
    "storage_path" "text",
    "file_hash" "text",
    "media_type" "text",
    "size_bytes" bigint,
    "extraction_error" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "library_resources_check" CHECK ((("url" IS NOT NULL) OR ("storage_path" IS NOT NULL))),
    CONSTRAINT "library_resources_kept_type_check" CHECK ((("storage_path" IS NULL) OR ("media_type" IS NOT NULL))),
    CONSTRAINT "library_resources_kind_check" CHECK (("kind" = ANY (ARRAY['pdf'::"text", 'audio'::"text", 'video'::"text", 'text'::"text", 'transcript'::"text", 'original'::"text", 'domain'::"text"]))),
    CONSTRAINT "library_resources_media_type_check" CHECK ((("media_type" IS NULL) OR ("media_type" = ANY (ARRAY['application/pdf'::"text", 'text/plain'::"text", 'text/markdown'::"text", 'text/vtt'::"text", 'application/x-subrip'::"text", 'audio/mpeg'::"text", 'audio/mp4'::"text", 'audio/ogg'::"text", 'audio/wav'::"text", 'audio/flac'::"text", 'video/mp4'::"text", 'video/webm'::"text", 'video/quicktime'::"text"])))),
    CONSTRAINT "library_resources_size_bytes_check" CHECK (("size_bytes" >= 0)),
    CONSTRAINT "library_resources_storage_path_check" CHECK ((("storage_path" IS NULL) OR (("storage_path" <> ''::"text") AND ("storage_path" !~ '(^/|\.\.)'::"text")))),
    CONSTRAINT "library_resources_url_check" CHECK ((("url" ~ '^https://'::"text") OR ("url" ~ '^/[^/]'::"text")))
);




CREATE TABLE IF NOT EXISTS "public"."library_shelves" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "parent_id" "uuid",
    "slug" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "sort" "text" DEFAULT 'title'::"text" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    "revision" integer DEFAULT 1 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ai_enabled" boolean DEFAULT true NOT NULL,
    "ai_weight" numeric,
    CONSTRAINT "library_shelves_ai_weight_check" CHECK ((("ai_weight" IS NULL) OR (("ai_weight" >= (0)::numeric) AND ("ai_weight" <= (5)::numeric)))),
    CONSTRAINT "library_shelves_check" CHECK (("parent_id" IS DISTINCT FROM "id")),
    CONSTRAINT "library_shelves_description_check" CHECK (("length"("description") <= 2000)),
    CONSTRAINT "library_shelves_slug_check" CHECK (("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "library_shelves_sort_check" CHECK (("sort" = ANY (ARRAY['title'::"text", 'position'::"text", 'date_asc'::"text", 'date_desc'::"text", 'custom'::"text"]))),
    CONSTRAINT "library_shelves_title_check" CHECK ((("length"("btrim"("title")) >= 1) AND ("length"("btrim"("title")) <= 200)))
);




COMMENT ON COLUMN "public"."library_shelves"."ai_enabled" IS 'Whether the works on this shelf (and, for a section, its series) answer searches and SubmissionAI.';



COMMENT ON COLUMN "public"."library_shelves"."ai_weight" IS 'How much the shelf''s passages count in answers: 1 is even; null takes the section''s, else even.';



CREATE TABLE IF NOT EXISTS "public"."library_work_authors" (
    "work_id" "uuid" NOT NULL,
    "author_id" "uuid" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    "role" "text" DEFAULT 'author'::"text" NOT NULL,
    CONSTRAINT "library_work_authors_role_check" CHECK (("role" = ANY (ARRAY['author'::"text", 'translator'::"text", 'editor'::"text", 'speaker'::"text"])))
);




CREATE TABLE IF NOT EXISTS "public"."library_work_topics" (
    "work_id" "uuid" NOT NULL,
    "topic_id" "uuid" NOT NULL
);




CREATE TABLE IF NOT EXISTS "public"."library_works" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "slug" "text" NOT NULL,
    "shelf_id" "uuid" NOT NULL,
    "source_id" "text" NOT NULL,
    "source_key" "text" NOT NULL,
    "title" "text" NOT NULL,
    "publisher" "text" DEFAULT ''::"text" NOT NULL,
    "format" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "published_on" "date",
    "position" integer,
    "authority" "text" DEFAULT 'unresolved'::"text" NOT NULL,
    "domain_ref" "jsonb",
    "meta" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "status" "text" DEFAULT 'published'::"text" NOT NULL,
    "access" "text" DEFAULT 'public'::"text" NOT NULL,
    "ai_allowed" boolean DEFAULT false NOT NULL,
    "ai_preface" "text" DEFAULT ''::"text" NOT NULL,
    "attention" "text",
    "import_hash" "text",
    "revision" integer DEFAULT 1 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "library_works_access_check" CHECK (("access" = ANY (ARRAY['public'::"text", 'staff'::"text"]))),
    CONSTRAINT "library_works_ai_preface_check" CHECK (("length"("ai_preface") <= 2000)),
    CONSTRAINT "library_works_authority_check" CHECK (("authority" = ANY (ARRAY['scripture'::"text", 'primary'::"text", 'secondary'::"text", 'unresolved'::"text"]))),
    CONSTRAINT "library_works_description_check" CHECK (("length"("description") <= 10000)),
    CONSTRAINT "library_works_domain_ref_check" CHECK ((("domain_ref" IS NULL) OR ("jsonb_typeof"("domain_ref") = 'object'::"text"))),
    CONSTRAINT "library_works_format_check" CHECK (("format" = ANY (ARRAY['scripture'::"text", 'book'::"text", 'recording'::"text", 'newsletter'::"text", 'article'::"text", 'document'::"text"]))),
    CONSTRAINT "library_works_publisher_check" CHECK (("length"("publisher") <= 500)),
    CONSTRAINT "library_works_slug_check" CHECK (("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "library_works_status_check" CHECK (("status" = ANY (ARRAY['published'::"text", 'unlisted'::"text"]))),
    CONSTRAINT "library_works_title_check" CHECK ((("length"("btrim"("title")) >= 1) AND ("length"("btrim"("title")) <= 500)))
);




CREATE OR REPLACE VIEW "public"."library_catalog" WITH ("security_invoker"='true') AS
 SELECT "w"."id",
    "w"."slug",
    "w"."title",
    "public"."library_credit_line"("w"."id") AS "author",
    "w"."publisher",
    "w"."format",
    "w"."description",
    "w"."published_on",
    "w"."position",
    "w"."status",
    "w"."access",
    "w"."ai_allowed",
    "w"."attention",
    "w"."created_at",
    "w"."updated_at",
    "w"."shelf_id",
    "s"."slug" AS "shelf_slug",
    "s"."title" AS "shelf_title",
    COALESCE("p"."id", "s"."id") AS "section_id",
    COALESCE("p"."slug", "s"."slug") AS "section_slug",
    COALESCE("p"."title", "s"."title") AS "section_title",
    ARRAY( SELECT "library_work_topics"."topic_id"
           FROM "public"."library_work_topics"
          WHERE ("library_work_topics"."work_id" = "w"."id")) AS "topic_ids",
    ARRAY( SELECT "library_work_authors"."author_id"
           FROM "public"."library_work_authors"
          WHERE ("library_work_authors"."work_id" = "w"."id")
          ORDER BY "library_work_authors"."position") AS "author_ids",
    ARRAY( SELECT "r"."kind"
           FROM "public"."library_resources" "r"
          WHERE (("r"."work_id" = "w"."id") AND ("r"."storage_path" IS NOT NULL))
          ORDER BY "r"."kind") AS "hosted",
    ARRAY( SELECT "r"."kind"
           FROM "public"."library_resources" "r"
          WHERE (("r"."work_id" = "w"."id") AND ("r"."url" ~~ 'https://%'::"text"))
          ORDER BY "r"."kind") AS "linked"
   FROM (("public"."library_works" "w"
     JOIN "public"."library_shelves" "s" ON (("s"."id" = "w"."shelf_id")))
     LEFT JOIN "public"."library_shelves" "p" ON (("p"."id" = "s"."parent_id")));




CREATE TABLE IF NOT EXISTS "public"."library_text_parts" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "work_id" "uuid" NOT NULL,
    "position" integer NOT NULL,
    "body" "text" NOT NULL,
    "location_kind" "text" NOT NULL,
    "page" "text",
    "block" integer,
    "chapter" integer,
    "verse" integer,
    "start_seconds" numeric,
    "end_seconds" numeric,
    "speaker" "text",
    "meta" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    CONSTRAINT "library_text_parts_body_check" CHECK (("length"("btrim"("body")) > 0)),
    CONSTRAINT "library_text_parts_check" CHECK (("end_seconds" >= "start_seconds")),
    CONSTRAINT "library_text_parts_check1" CHECK ((("location_kind" <> 'time'::"text") OR ("start_seconds" IS NOT NULL))),
    CONSTRAINT "library_text_parts_check2" CHECK ((("location_kind" <> 'page'::"text") OR ("page" IS NOT NULL))),
    CONSTRAINT "library_text_parts_check3" CHECK ((("location_kind" <> ALL (ARRAY['verse'::"text", 'footnote'::"text"])) OR (("chapter" IS NOT NULL) AND ("verse" IS NOT NULL)))),
    CONSTRAINT "library_text_parts_check4" CHECK ((("location_kind" <> 'block'::"text") OR ("block" IS NOT NULL))),
    CONSTRAINT "library_text_parts_location_kind_check" CHECK (("location_kind" = ANY (ARRAY['paragraph'::"text", 'page'::"text", 'time'::"text", 'verse'::"text", 'footnote'::"text", 'block'::"text"]))),
    CONSTRAINT "library_text_parts_position_check" CHECK (("position" >= 0)),
    CONSTRAINT "library_text_parts_start_seconds_check" CHECK (("start_seconds" >= (0)::numeric))
);




CREATE TABLE IF NOT EXISTS "public"."library_topics" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "slug" "text" NOT NULL,
    "title" "text" NOT NULL,
    "revision" integer DEFAULT 1 NOT NULL,
    CONSTRAINT "library_topics_slug_check" CHECK (("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "library_topics_title_check" CHECK ((("length"("btrim"("title")) >= 1) AND ("length"("btrim"("title")) <= 500)))
);




CREATE TABLE IF NOT EXISTS "public"."locations" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "name" "text" NOT NULL,
    "address" "text" DEFAULT ''::"text" NOT NULL,
    "latitude" double precision,
    "longitude" double precision,
    "place_id" "text" DEFAULT ''::"text" NOT NULL,
    "notes" "text" DEFAULT ''::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);




COMMENT ON TABLE "public"."locations" IS 'A place to gather, shared across the communities that use it; a meetup points at one.';



CREATE TABLE IF NOT EXISTS "public"."media" (
    "id" bigint NOT NULL,
    "category" "text" NOT NULL,
    "title" "text" NOT NULL,
    "transcript" "text" NOT NULL,
    "youtube_id" "text" NOT NULL,
    "youtube_timestamp" "text" NOT NULL,
    "start_timestamp" "text" NOT NULL,
    "end_timestamp" "text" NOT NULL
);




CREATE TABLE IF NOT EXISTS "public"."newsletters" (
    "id" bigint NOT NULL,
    "year" bigint NOT NULL,
    "month" "text" NOT NULL,
    "page" smallint NOT NULL,
    "content" "text",
    "html_tag" "text" NOT NULL
);




CREATE TABLE IF NOT EXISTS "public"."online_communities" (
    "id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "platform" "text" NOT NULL,
    "url" "text" NOT NULL,
    "language" "text" DEFAULT 'en'::"text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "members" integer,
    "community_id" "text",
    "published" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "access" "text" DEFAULT 'public'::"text" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "online_communities_access_check" CHECK (("access" = ANY (ARRAY['public'::"text", 'invite'::"text"]))),
    CONSTRAINT "online_communities_id_check" CHECK (("id" ~ '^[a-z][a-z0-9]{0,11}$'::"text")),
    CONSTRAINT "online_communities_name_check" CHECK (("btrim"("name") <> ''::"text")),
    CONSTRAINT "online_communities_platform_check" CHECK (("platform" = ANY (ARRAY['discord'::"text", 'whatsapp'::"text", 'facebook'::"text", 'reddit'::"text"]))),
    CONSTRAINT "online_communities_url_check" CHECK (("url" ~ '^https?://'::"text"))
);




COMMENT ON TABLE "public"."online_communities" IS 'A group online (a Discord server, a WhatsApp or Facebook group), on its own or a community''s, by its short id.';



COMMENT ON COLUMN "public"."online_communities"."access" IS 'public: anyone joins by the link; invite: ask one of its contacts.';



CREATE TABLE IF NOT EXISTS "public"."online_community_contacts" (
    "online_id" "text" NOT NULL,
    "contact_id" "uuid" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL
);




COMMENT ON TABLE "public"."online_community_contacts" IS 'Who to ask for a group by invite.';



CREATE TABLE IF NOT EXISTS "public"."preferences" (
    "user_id" "uuid" NOT NULL,
    "key" "text" NOT NULL,
    "value" "jsonb" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "preferences_key_check" CHECK (("key" ~ '^[a-z][a-z0-9.-]*$'::"text")),
    CONSTRAINT "preferences_key_length" CHECK (("length"("key") <= 64)),
    CONSTRAINT "preferences_value_size" CHECK (("pg_column_size"("value") <= 4096))
);




COMMENT ON TABLE "public"."preferences" IS 'A person''s settings, one row each, keyed by name. Runtime data; written only through set_preference.';



CREATE TABLE IF NOT EXISTS "public"."quran_chapters" (
    "chapter_number" integer NOT NULL,
    "verse_count" integer NOT NULL,
    "revelation_order" integer NOT NULL,
    "title_english" "text" NOT NULL,
    "title_arabic" "text" NOT NULL,
    "title_transliterated" "text" NOT NULL,
    "title_turkish" "text" NOT NULL,
    "title_french" "text" NOT NULL,
    "title_german" "text" NOT NULL,
    "title_bahasa" "text" NOT NULL,
    "title_persian" "text" NOT NULL,
    "title_tamil" "text" NOT NULL,
    "title_swedish" "text" NOT NULL,
    "title_russian" "text" NOT NULL,
    "title_bengali" "text" NOT NULL,
    "title_urdu" "text" NOT NULL,
    "title_spanish" "text" NOT NULL
);




CREATE TABLE IF NOT EXISTS "public"."quran_document_blocks" (
    "document" "text" NOT NULL,
    "position" integer NOT NULL,
    "page" "text" NOT NULL,
    "kind" "text" NOT NULL,
    "content" "jsonb" NOT NULL,
    "plain" "text" GENERATED ALWAYS AS ("btrim"("regexp_replace"(COALESCE("public"."document_plain"("content"), ''::"text"), '\s+'::"text", ' '::"text", 'g'::"text"))) STORED,
    CONSTRAINT "quran_document_blocks_kind_check" CHECK (("kind" = ANY (ARRAY['heading'::"text", 'paragraph'::"text", 'display'::"text", 'list'::"text", 'quote'::"text", 'note'::"text", 'table'::"text", 'figure'::"text", 'divider'::"text"])))
);




COMMENT ON TABLE "public"."quran_document_blocks" IS 'The documents'' text, block by block in reading order, each with the book page it starts on.';



COMMENT ON COLUMN "public"."quran_document_blocks"."plain" IS 'The block''s text without its emphasis, generated from content, for search.';



CREATE TABLE IF NOT EXISTS "public"."quran_document_figures" (
    "id" "text" NOT NULL,
    "mime" "text" DEFAULT 'image/png'::"text" NOT NULL,
    "width" integer NOT NULL,
    "height" integer NOT NULL,
    "data" "bytea" NOT NULL,
    CONSTRAINT "quran_document_figures_id_check" CHECK (("id" ~ '^[0-9a-f]{12}$'::"text"))
);




COMMENT ON TABLE "public"."quran_document_figures" IS 'Pictures the documents show, keyed by a hash of their bytes: scans, diagrams, Arabic words.';



CREATE TABLE IF NOT EXISTS "public"."quran_documents" (
    "key" "text" NOT NULL,
    "appendix_number" integer,
    "title" "text" NOT NULL,
    "position" integer NOT NULL,
    "first_page" "text" NOT NULL,
    "last_page" "text" NOT NULL,
    "source_pdf" "text" NOT NULL,
    "preview" "text",
    CONSTRAINT "quran_documents_appendix" CHECK (((("key" = 'introduction'::"text") AND ("appendix_number" IS NULL)) OR ("key" = ('appendix-'::"text" || ("appendix_number")::"text")))),
    CONSTRAINT "quran_documents_appendix_number_check" CHECK ((("appendix_number" >= 1) AND ("appendix_number" <= 38))),
    CONSTRAINT "quran_documents_key_check" CHECK ((("key" = 'introduction'::"text") OR ("key" ~ '^appendix-([1-9]|[12][0-9]|3[0-8])$'::"text")))
);




COMMENT ON TABLE "public"."quran_documents" IS 'The introduction and the appendices, one row each, in reading order. Their text is in quran_document_blocks.';



COMMENT ON COLUMN "public"."quran_documents"."preview" IS 'The appendix''s opening lines, for its card; null for the introduction.';



CREATE TABLE IF NOT EXISTS "public"."quran_footnotes" (
    "verse_id" "text" NOT NULL,
    "english" "text" NOT NULL,
    "chapter_number" integer NOT NULL,
    "verse_number" integer NOT NULL,
    "turkish" "text" NOT NULL,
    "french" "text" NOT NULL,
    "german" "text" NOT NULL,
    "bahasa" "text" NOT NULL,
    "persian" "text" NOT NULL,
    "tamil" "text" NOT NULL,
    "swedish" "text" NOT NULL,
    "russian" "text" NOT NULL,
    "bengali" "text" NOT NULL,
    "spanish" "text" NOT NULL,
    "urdu" "text" NOT NULL
);




CREATE TABLE IF NOT EXISTS "public"."quran_overviews" (
    "name" "text" NOT NULL,
    "text" "text" NOT NULL,
    "sources" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "model" "text" NOT NULL,
    "generated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "kind" "text" DEFAULT 'prophet'::"text" NOT NULL,
    CONSTRAINT "quran_overviews_kind_check" CHECK (("kind" = ANY (ARRAY['prophet'::"text", 'theme'::"text", 'sura'::"text", 'document'::"text"])))
);




COMMENT ON TABLE "public"."quran_overviews" IS 'The AI account at the head of a page: each prophet''s, each theme''s, each sura''s, and the introduction''s and each appendix''s. Written by the ai service.';



CREATE TABLE IF NOT EXISTS "public"."quran_subtitles" (
    "verse_id" "text" NOT NULL,
    "english" "text" NOT NULL,
    "chapter_number" integer NOT NULL,
    "verse_number" integer NOT NULL,
    "turkish" "text" NOT NULL,
    "french" "text" NOT NULL,
    "german" "text" NOT NULL,
    "bahasa" "text" NOT NULL,
    "persian" "text" NOT NULL,
    "tamil" "text" NOT NULL,
    "swedish" "text" NOT NULL,
    "russian" "text" NOT NULL,
    "bengali" "text" NOT NULL,
    "spanish" "text" NOT NULL,
    "urdu" "text" NOT NULL
);




CREATE TABLE IF NOT EXISTS "public"."quran_suggestion_runs" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "started_at" timestamp with time zone NOT NULL,
    "finished_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ok" boolean NOT NULL,
    "written" integer DEFAULT 0 NOT NULL,
    "error" "text",
    "detail" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "model" "text",
    "prompt_version" "text",
    "checked" integer DEFAULT 0 NOT NULL
);




COMMENT ON TABLE "public"."quran_suggestion_runs" IS 'One row per run of cron-quran: when, whether it published, how many cards, and the reasons when not.';



COMMENT ON COLUMN "public"."quran_suggestion_runs"."model" IS 'The model the run asked, as the worker was configured (OPENAI_MODEL or its default).';



COMMENT ON COLUMN "public"."quran_suggestion_runs"."prompt_version" IS 'PROMPT_VERSION from suggest-quran/shelves.ts: which brief and check produced the batch.';



COMMENT ON COLUMN "public"."quran_suggestion_runs"."checked" IS 'How many theme and prophet cards had their passages read back to the model to confirm the subject, passed or not.';



CREATE TABLE IF NOT EXISTS "public"."quran_suggestions" (
    "slot" "text" NOT NULL,
    "kind" "text" NOT NULL,
    "chapter_number" integer,
    "verse_number" integer,
    "appendix_number" integer,
    "note" "text" DEFAULT ''::"text" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    "generated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "section" "text" DEFAULT 'themes'::"text" NOT NULL,
    "title" "text" DEFAULT ''::"text" NOT NULL,
    "query" "text",
    "figure" "text",
    CONSTRAINT "quran_suggestions_appendix_number_check" CHECK ((("appendix_number" >= 1) AND ("appendix_number" <= 38))),
    CONSTRAINT "quran_suggestions_chapter_number_check" CHECK ((("chapter_number" >= 1) AND ("chapter_number" <= 114))),
    CONSTRAINT "quran_suggestions_kind_check" CHECK (("kind" = ANY (ARRAY['verse'::"text", 'chapter'::"text", 'appendix'::"text", 'search'::"text", 'question'::"text"]))),
    CONSTRAINT "quran_suggestions_section_check" CHECK (("section" = ANY (ARRAY['today'::"text", 'themes'::"text", 'prophets'::"text", 'questions'::"text", 'begin'::"text", 'appendices'::"text"]))),
    CONSTRAINT "quran_suggestions_target" CHECK (((("kind" = 'verse'::"text") AND ("chapter_number" IS NOT NULL) AND ("verse_number" IS NOT NULL) AND ("appendix_number" IS NULL) AND ("query" IS NULL)) OR (("kind" = 'chapter'::"text") AND ("chapter_number" IS NOT NULL) AND ("verse_number" IS NULL) AND ("appendix_number" IS NULL) AND ("query" IS NULL)) OR (("kind" = 'appendix'::"text") AND ("appendix_number" IS NOT NULL) AND ("chapter_number" IS NULL) AND ("verse_number" IS NULL) AND ("query" IS NULL)) OR (("kind" = 'search'::"text") AND ("query" IS NOT NULL) AND ("chapter_number" IS NULL) AND ("verse_number" IS NULL) AND ("appendix_number" IS NULL)) OR (("kind" = 'question'::"text") AND ("query" IS NULL) AND ("chapter_number" IS NULL) AND ("verse_number" IS NULL) AND ("appendix_number" IS NULL)))),
    CONSTRAINT "quran_suggestions_verse_number_check" CHECK (("verse_number" >= 0))
);




COMMENT ON TABLE "public"."quran_suggestions" IS 'Places to begin on the Quran''s front page. Written by the cron-quran worker on a schedule.';



COMMENT ON COLUMN "public"."quran_suggestions"."section" IS 'today | themes | prophets | questions | begin | appendices. The shelf the card sits on.';



COMMENT ON COLUMN "public"."quran_suggestions"."title" IS 'The card''s name; for kind = question, the question itself, as the chat is first asked it.';



COMMENT ON COLUMN "public"."quran_suggestions"."query" IS 'For kind = search: what the card searches for. Theme and prophet cards carry verse references, "2:3, 8:4-5, 9:21".';



COMMENT ON COLUMN "public"."quran_suggestions"."figure" IS 'A figure name from the web app for the card art, or null.';



CREATE TABLE IF NOT EXISTS "public"."quran_verse_notes" (
    "verse_id" "text" NOT NULL,
    "chapter_number" integer NOT NULL,
    "verse_number" integer NOT NULL,
    "gist" "text" NOT NULL,
    "related" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "topics" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "model" "text" NOT NULL,
    "generated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "quran_verse_notes_gist_check" CHECK ((("length"("gist") >= 1) AND ("length"("gist") <= 400)))
);




COMMENT ON TABLE "public"."quran_verse_notes" IS 'A note on each verse: what it asks of the reader (gist), the verses that bear on it most (related, verse keys), and its topics. Written by the ai service.';



CREATE TABLE IF NOT EXISTS "public"."quran_verses" (
    "verse_index" integer NOT NULL,
    "verse_id" "text" NOT NULL,
    "english" "text" NOT NULL,
    "arabic" "text" NOT NULL,
    "transliterated" "text" NOT NULL,
    "arabic_clean" "text" NOT NULL,
    "chapter_number" integer NOT NULL,
    "verse_number" integer NOT NULL,
    "turkish" "text" NOT NULL,
    "french" "text" NOT NULL,
    "german" "text" NOT NULL,
    "bahasa" "text" NOT NULL,
    "persian" "text" NOT NULL,
    "tamil" "text" NOT NULL,
    "swedish" "text" NOT NULL,
    "russian" "text" NOT NULL,
    "bengali" "text" NOT NULL,
    "urdu" "text" NOT NULL,
    "spanish" "text" NOT NULL
);




CREATE TABLE IF NOT EXISTS "public"."quran_words" (
    "verse_id" "text" NOT NULL,
    "word_index" integer NOT NULL,
    "root_word" "text" NOT NULL,
    "arabic" "text" NOT NULL,
    "english" "text" NOT NULL,
    "transliterated" "text" NOT NULL,
    "meanings" "text",
    "chapter_number" integer NOT NULL,
    "verse_number" integer NOT NULL
);




CREATE TABLE IF NOT EXISTS "public"."role_changes" (
    "id" "uuid" DEFAULT "public"."uuid7"() NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "old_role" "public"."app_role" NOT NULL,
    "new_role" "public"."app_role" NOT NULL,
    "actor" "uuid",
    "actor_label" "text",
    "actor_role" "text" NOT NULL,
    "changed_at" timestamp with time zone DEFAULT "now"() NOT NULL
);




COMMENT ON TABLE "public"."role_changes" IS 'Every change of an account''s role: whose, from what, to what, by whom, when. Written by a trigger on profiles; read by admins.';



CREATE TABLE IF NOT EXISTS "public"."search_overviews" (
    "scope" "text" NOT NULL,
    "query" "text" NOT NULL,
    "text" "text" NOT NULL,
    "sources" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "model" "text" NOT NULL,
    "generated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "search_overviews_query_check" CHECK ((("query" = "lower"("query")) AND (("length"("query") >= 1) AND ("length"("query") <= 200)))),
    CONSTRAINT "search_overviews_scope_check" CHECK (("scope" ~ '^[a-z]+$'::"text"))
);




COMMENT ON TABLE "public"."search_overviews" IS 'The overview above a search''s results, written ahead for the searches readers make most: the scope searched and the words, lowercased. The ai service answers from a row before asking a model.';



ALTER TABLE ONLY "public"."ai_allowance_resets"
    ADD CONSTRAINT "ai_allowance_resets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_chat_usage"
    ADD CONSTRAINT "ai_chat_usage_pkey" PRIMARY KEY ("subject");



ALTER TABLE ONLY "public"."ai_documents"
    ADD CONSTRAINT "ai_documents_key" UNIQUE ("source_id", "key");



ALTER TABLE ONLY "public"."ai_documents"
    ADD CONSTRAINT "ai_documents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_limits"
    ADD CONSTRAINT "ai_limits_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_overview_usage"
    ADD CONSTRAINT "ai_overview_usage_pkey" PRIMARY KEY ("subject");



ALTER TABLE ONLY "public"."ai_passages"
    ADD CONSTRAINT "ai_passages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_passages"
    ADD CONSTRAINT "ai_passages_position" UNIQUE ("document_id", "position");



ALTER TABLE ONLY "public"."ai_prompts"
    ADD CONSTRAINT "ai_prompts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_runs"
    ADD CONSTRAINT "ai_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_service_usage"
    ADD CONSTRAINT "ai_service_usage_pkey" PRIMARY KEY ("day");



ALTER TABLE ONLY "public"."ai_sources"
    ADD CONSTRAINT "ai_sources_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_token_reservations"
    ADD CONSTRAINT "ai_token_reservations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."artwork_generations"
    ADD CONSTRAINT "artwork_generations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."artwork_prompts"
    ADD CONSTRAINT "artwork_prompts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."communities"
    ADD CONSTRAINT "communities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."community_contacts"
    ADD CONSTRAINT "community_contacts_pkey" PRIMARY KEY ("community_id", "contact_id");



ALTER TABLE ONLY "public"."community_locations"
    ADD CONSTRAINT "community_locations_pkey" PRIMARY KEY ("community_id", "location_id");



ALTER TABLE ONLY "public"."community_meetups"
    ADD CONSTRAINT "community_meetups_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."content_changes"
    ADD CONSTRAINT "content_changes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."library_authors"
    ADD CONSTRAINT "library_authors_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."library_authors"
    ADD CONSTRAINT "library_authors_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."library_resources"
    ADD CONSTRAINT "library_resources_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."library_resources"
    ADD CONSTRAINT "library_resources_work_id_storage_path_key" UNIQUE ("work_id", "storage_path");



ALTER TABLE ONLY "public"."library_shelves"
    ADD CONSTRAINT "library_shelves_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."library_shelves"
    ADD CONSTRAINT "library_shelves_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."library_text_parts"
    ADD CONSTRAINT "library_text_parts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."library_text_parts"
    ADD CONSTRAINT "library_text_parts_work_id_position_key" UNIQUE ("work_id", "position");



ALTER TABLE ONLY "public"."library_topics"
    ADD CONSTRAINT "library_topics_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."library_topics"
    ADD CONSTRAINT "library_topics_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."library_work_authors"
    ADD CONSTRAINT "library_work_authors_pkey" PRIMARY KEY ("work_id", "author_id");



ALTER TABLE ONLY "public"."library_work_topics"
    ADD CONSTRAINT "library_work_topics_pkey" PRIMARY KEY ("work_id", "topic_id");



ALTER TABLE ONLY "public"."library_works"
    ADD CONSTRAINT "library_works_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."library_works"
    ADD CONSTRAINT "library_works_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."library_works"
    ADD CONSTRAINT "library_works_source_id_source_key_key" UNIQUE ("source_id", "source_key");



ALTER TABLE ONLY "public"."locations"
    ADD CONSTRAINT "locations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."media"
    ADD CONSTRAINT "media_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."newsletters"
    ADD CONSTRAINT "newsletters_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."online_communities"
    ADD CONSTRAINT "online_communities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."online_community_contacts"
    ADD CONSTRAINT "online_community_contacts_pkey" PRIMARY KEY ("online_id", "contact_id");



ALTER TABLE ONLY "public"."preferences"
    ADD CONSTRAINT "preferences_pkey" PRIMARY KEY ("user_id", "key");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."quran_chapters"
    ADD CONSTRAINT "quran_chapters_pkey" PRIMARY KEY ("chapter_number");



ALTER TABLE ONLY "public"."quran_chapters"
    ADD CONSTRAINT "quran_chapters_revelation_order_key" UNIQUE ("revelation_order");



ALTER TABLE ONLY "public"."quran_document_blocks"
    ADD CONSTRAINT "quran_document_blocks_pkey" PRIMARY KEY ("document", "position");



ALTER TABLE ONLY "public"."quran_document_figures"
    ADD CONSTRAINT "quran_document_figures_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."quran_documents"
    ADD CONSTRAINT "quran_documents_appendix_number_key" UNIQUE ("appendix_number");



ALTER TABLE ONLY "public"."quran_documents"
    ADD CONSTRAINT "quran_documents_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."quran_documents"
    ADD CONSTRAINT "quran_documents_position_key" UNIQUE ("position");



ALTER TABLE ONLY "public"."quran_footnotes"
    ADD CONSTRAINT "quran_footnotes_pkey" PRIMARY KEY ("verse_id");



ALTER TABLE ONLY "public"."quran_overviews"
    ADD CONSTRAINT "quran_overviews_pkey" PRIMARY KEY ("kind", "name");



ALTER TABLE ONLY "public"."quran_subtitles"
    ADD CONSTRAINT "quran_subtitles_pkey" PRIMARY KEY ("verse_id");



ALTER TABLE ONLY "public"."quran_suggestion_runs"
    ADD CONSTRAINT "quran_suggestion_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."quran_suggestions"
    ADD CONSTRAINT "quran_suggestions_pkey" PRIMARY KEY ("slot");



ALTER TABLE ONLY "public"."quran_verse_notes"
    ADD CONSTRAINT "quran_verse_notes_pkey" PRIMARY KEY ("verse_id");



ALTER TABLE ONLY "public"."quran_verses"
    ADD CONSTRAINT "quran_verses_chapter_number_verse_number_key" UNIQUE ("chapter_number", "verse_number");



ALTER TABLE ONLY "public"."quran_verses"
    ADD CONSTRAINT "quran_verses_pkey" PRIMARY KEY ("verse_id");



ALTER TABLE ONLY "public"."quran_verses"
    ADD CONSTRAINT "quran_verses_verse_index_key" UNIQUE ("verse_index");



ALTER TABLE ONLY "public"."quran_words"
    ADD CONSTRAINT "quran_words_pkey" PRIMARY KEY ("verse_id", "word_index");



ALTER TABLE ONLY "public"."role_changes"
    ADD CONSTRAINT "role_changes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."search_overviews"
    ADD CONSTRAINT "search_overviews_pkey" PRIMARY KEY ("scope", "query");



CREATE INDEX "ai_allowance_resets_actor" ON "public"."ai_allowance_resets" USING "btree" ("actor");



CREATE INDEX "ai_allowance_resets_target" ON "public"."ai_allowance_resets" USING "btree" ("target");



CREATE UNIQUE INDEX "ai_chat_usage_user" ON "public"."ai_chat_usage" USING "btree" ("user_id") WHERE ("user_id" IS NOT NULL);



CREATE INDEX "ai_chat_usage_user_id_idx" ON "public"."ai_chat_usage" USING "btree" ("user_id");



CREATE INDEX "ai_documents_library_idx" ON "public"."ai_documents" USING "btree" ("library_work_id");



CREATE INDEX "ai_passages_embedding" ON "public"."ai_passages" USING "hnsw" ("embedding" "extensions"."vector_cosine_ops");



CREATE INDEX "ai_passages_search" ON "public"."ai_passages" USING "gin" ("search");



CREATE INDEX "ai_runs_recent" ON "public"."ai_runs" USING "btree" ("finished_at" DESC);



CREATE INDEX "ai_token_reservations_day" ON "public"."ai_token_reservations" USING "btree" ("day");



CREATE INDEX "artwork_generations_created_by_idx" ON "public"."artwork_generations" USING "btree" ("created_by");



CREATE INDEX "artwork_generations_prompt_id_idx" ON "public"."artwork_generations" USING "btree" ("prompt_id");



CREATE INDEX "artwork_generations_recent" ON "public"."artwork_generations" USING "btree" ("created_at" DESC);



CREATE INDEX "artwork_prompts_parent_id_idx" ON "public"."artwork_prompts" USING "btree" ("parent_id");



CREATE INDEX "community_contacts_contact" ON "public"."community_contacts" USING "btree" ("contact_id");



CREATE INDEX "community_locations_location" ON "public"."community_locations" USING "btree" ("location_id");



CREATE INDEX "community_meetups_location" ON "public"."community_meetups" USING "btree" ("location_id");



CREATE UNIQUE INDEX "community_meetups_one_per_community" ON "public"."community_meetups" USING "btree" ("community_id");



CREATE INDEX "content_changes_recent" ON "public"."content_changes" USING "btree" ("changed_at" DESC);



CREATE INDEX "content_changes_row" ON "public"."content_changes" USING "btree" ("table_name", "row_key");



CREATE INDEX "library_shelves_parent_idx" ON "public"."library_shelves" USING "btree" ("parent_id", "position");



CREATE INDEX "library_work_authors_author_idx" ON "public"."library_work_authors" USING "btree" ("author_id", "work_id");



CREATE INDEX "library_work_topics_topic_idx" ON "public"."library_work_topics" USING "btree" ("topic_id", "work_id");



CREATE INDEX "library_works_shelf_idx" ON "public"."library_works" USING "btree" ("shelf_id", "published_on", "position");



CREATE INDEX "online_communities_community" ON "public"."online_communities" USING "btree" ("community_id");



CREATE INDEX "online_community_contacts_contact" ON "public"."online_community_contacts" USING "btree" ("contact_id");



CREATE INDEX "profiles_community" ON "public"."profiles" USING "btree" ("community_id");



CREATE INDEX "profiles_joined" ON "public"."profiles" USING "btree" ("created_at", "id");



CREATE INDEX "quran_footnotes_chapter" ON "public"."quran_footnotes" USING "btree" ("chapter_number", "verse_number");



CREATE INDEX "quran_subtitles_chapter" ON "public"."quran_subtitles" USING "btree" ("chapter_number", "verse_number");



CREATE INDEX "quran_suggestion_runs_recent" ON "public"."quran_suggestion_runs" USING "btree" ("finished_at" DESC);



CREATE INDEX "quran_verse_notes_chapter" ON "public"."quran_verse_notes" USING "btree" ("chapter_number", "verse_number");



CREATE INDEX "quran_verse_notes_topics" ON "public"."quran_verse_notes" USING "gin" ("topics");



CREATE INDEX "quran_words_chapter" ON "public"."quran_words" USING "btree" ("chapter_number", "verse_number", "word_index");



CREATE INDEX "quran_words_root" ON "public"."quran_words" USING "btree" ("root_word");



CREATE INDEX "role_changes_profile" ON "public"."role_changes" USING "btree" ("profile_id", "changed_at" DESC);



CREATE OR REPLACE VIEW "public"."ai_source_summary" WITH ("security_invoker"='true') AS
 SELECT "s"."id",
    "s"."kind",
    "s"."title",
    "s"."description",
    "s"."enabled",
    "s"."updated_at",
    ("count"("d"."id"))::integer AS "documents",
    ("count"("d"."id") FILTER (WHERE (NOT "d"."enabled")))::integer AS "documents_off",
    (COALESCE("sum"("d"."passage_count"), (0)::bigint))::integer AS "passages",
    "max"("d"."indexed_at") AS "last_indexed_at",
    ("count"("d"."id") FILTER (WHERE ("d"."last_error" IS NOT NULL)))::integer AS "documents_failed"
   FROM ("public"."ai_sources" "s"
     LEFT JOIN "public"."ai_documents" "d" ON (("d"."source_id" = "s"."id")))
  GROUP BY "s"."id";



CREATE OR REPLACE TRIGGER "ai_limits_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."ai_limits" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "ai_limits_refuse_truncate" BEFORE TRUNCATE ON "public"."ai_limits" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "ai_limits_touch" BEFORE UPDATE ON "public"."ai_limits" FOR EACH ROW EXECUTE FUNCTION "public"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "ai_passages_source" BEFORE INSERT OR UPDATE OF "document_id" ON "public"."ai_passages" FOR EACH ROW EXECUTE FUNCTION "public"."passage_source"();



CREATE OR REPLACE TRIGGER "ai_prompts_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."ai_prompts" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "ai_prompts_refuse_truncate" BEFORE TRUNCATE ON "public"."ai_prompts" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "ai_prompts_touch" BEFORE UPDATE ON "public"."ai_prompts" FOR EACH ROW EXECUTE FUNCTION "public"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "ai_sources_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."ai_sources" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "ai_sources_refuse_truncate" BEFORE TRUNCATE ON "public"."ai_sources" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "ai_sources_touch" BEFORE UPDATE ON "public"."ai_sources" FOR EACH ROW EXECUTE FUNCTION "public"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "artwork_prompts_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."artwork_prompts" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "artwork_prompts_refuse_truncate" BEFORE TRUNCATE ON "public"."artwork_prompts" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "artwork_prompts_touch" BEFORE UPDATE ON "public"."artwork_prompts" FOR EACH ROW EXECUTE FUNCTION "public"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "communities_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."communities" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "communities_refuse_truncate" BEFORE TRUNCATE ON "public"."communities" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "communities_touch" BEFORE UPDATE ON "public"."communities" FOR EACH ROW EXECUTE FUNCTION "public"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "community_contacts_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."community_contacts" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "community_contacts_refuse_truncate" BEFORE TRUNCATE ON "public"."community_contacts" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "community_locations_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."community_locations" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "community_locations_refuse_truncate" BEFORE TRUNCATE ON "public"."community_locations" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "community_meetups_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."community_meetups" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "community_meetups_refuse_truncate" BEFORE TRUNCATE ON "public"."community_meetups" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "community_meetups_touch" BEFORE UPDATE ON "public"."community_meetups" FOR EACH ROW EXECUTE FUNCTION "public"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "contacts_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."contacts" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "contacts_refuse_truncate" BEFORE TRUNCATE ON "public"."contacts" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "contacts_touch" BEFORE UPDATE ON "public"."contacts" FOR EACH ROW EXECUTE FUNCTION "public"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "library_authors_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."library_authors" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "library_authors_refuse_truncate" BEFORE TRUNCATE ON "public"."library_authors" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "library_resources_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."library_resources" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "library_resources_refuse_truncate" BEFORE TRUNCATE ON "public"."library_resources" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "library_shelves_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."library_shelves" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "library_shelves_refuse_truncate" BEFORE TRUNCATE ON "public"."library_shelves" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "library_text_parts_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."library_text_parts" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "library_text_parts_refuse_truncate" BEFORE TRUNCATE ON "public"."library_text_parts" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "library_topics_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."library_topics" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "library_topics_refuse_truncate" BEFORE TRUNCATE ON "public"."library_topics" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "library_work_authors_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."library_work_authors" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "library_work_authors_refuse_truncate" BEFORE TRUNCATE ON "public"."library_work_authors" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "library_work_topics_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."library_work_topics" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "library_work_topics_refuse_truncate" BEFORE TRUNCATE ON "public"."library_work_topics" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "library_works_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."library_works" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "library_works_refuse_truncate" BEFORE TRUNCATE ON "public"."library_works" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "locations_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."locations" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "locations_refuse_truncate" BEFORE TRUNCATE ON "public"."locations" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "locations_touch" BEFORE UPDATE ON "public"."locations" FOR EACH ROW EXECUTE FUNCTION "public"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "media_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."media" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "media_refuse_truncate" BEFORE TRUNCATE ON "public"."media" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "newsletters_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."newsletters" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "newsletters_refuse_truncate" BEFORE TRUNCATE ON "public"."newsletters" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "online_communities_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."online_communities" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "online_communities_refuse_truncate" BEFORE TRUNCATE ON "public"."online_communities" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "online_communities_touch" BEFORE UPDATE ON "public"."online_communities" FOR EACH ROW EXECUTE FUNCTION "public"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "online_community_contacts_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."online_community_contacts" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "online_community_contacts_refuse_truncate" BEFORE TRUNCATE ON "public"."online_community_contacts" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "profiles_guard_role_rank" BEFORE UPDATE OF "role" ON "public"."profiles" FOR EACH ROW WHEN (("old"."role" IS DISTINCT FROM "new"."role")) EXECUTE FUNCTION "public"."guard_role_rank"();



CREATE OR REPLACE TRIGGER "profiles_keep_an_admin" BEFORE UPDATE OF "role" ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."keep_an_admin"();



CREATE OR REPLACE TRIGGER "profiles_record_role_changes" AFTER UPDATE OF "role" ON "public"."profiles" FOR EACH ROW WHEN (("old"."role" IS DISTINCT FROM "new"."role")) EXECUTE FUNCTION "public"."record_role_change"();



CREATE OR REPLACE TRIGGER "profiles_touch" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "quran_chapters_library_added" AFTER INSERT ON "public"."quran_chapters" REFERENCING NEW TABLE AS "new_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_chapters_library_changed" AFTER UPDATE ON "public"."quran_chapters" REFERENCING OLD TABLE AS "old_rows" NEW TABLE AS "new_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_chapters_library_removed" AFTER DELETE ON "public"."quran_chapters" REFERENCING OLD TABLE AS "old_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_chapters_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."quran_chapters" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "quran_chapters_refuse_truncate" BEFORE TRUNCATE ON "public"."quran_chapters" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "quran_document_blocks_library_added" AFTER INSERT ON "public"."quran_document_blocks" REFERENCING NEW TABLE AS "new_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_document_blocks_library_changed" AFTER UPDATE ON "public"."quran_document_blocks" REFERENCING OLD TABLE AS "old_rows" NEW TABLE AS "new_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_document_blocks_library_removed" AFTER DELETE ON "public"."quran_document_blocks" REFERENCING OLD TABLE AS "old_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_document_blocks_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."quran_document_blocks" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "quran_document_blocks_refuse_truncate" BEFORE TRUNCATE ON "public"."quran_document_blocks" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "quran_document_figures_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."quran_document_figures" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "quran_document_figures_refuse_truncate" BEFORE TRUNCATE ON "public"."quran_document_figures" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "quran_documents_library_added" AFTER INSERT ON "public"."quran_documents" REFERENCING NEW TABLE AS "new_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_documents_library_changed" AFTER UPDATE ON "public"."quran_documents" REFERENCING OLD TABLE AS "old_rows" NEW TABLE AS "new_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_documents_library_removed" AFTER DELETE ON "public"."quran_documents" REFERENCING OLD TABLE AS "old_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_documents_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."quran_documents" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "quran_documents_refuse_truncate" BEFORE TRUNCATE ON "public"."quran_documents" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "quran_footnotes_library_added" AFTER INSERT ON "public"."quran_footnotes" REFERENCING NEW TABLE AS "new_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_footnotes_library_changed" AFTER UPDATE ON "public"."quran_footnotes" REFERENCING OLD TABLE AS "old_rows" NEW TABLE AS "new_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_footnotes_library_removed" AFTER DELETE ON "public"."quran_footnotes" REFERENCING OLD TABLE AS "old_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_footnotes_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."quran_footnotes" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "quran_footnotes_refuse_truncate" BEFORE TRUNCATE ON "public"."quran_footnotes" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "quran_overviews_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."quran_overviews" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "quran_overviews_refuse_truncate" BEFORE TRUNCATE ON "public"."quran_overviews" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "quran_subtitles_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."quran_subtitles" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "quran_subtitles_refuse_truncate" BEFORE TRUNCATE ON "public"."quran_subtitles" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "quran_verse_notes_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."quran_verse_notes" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "quran_verse_notes_refuse_truncate" BEFORE TRUNCATE ON "public"."quran_verse_notes" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "quran_verses_library_added" AFTER INSERT ON "public"."quran_verses" REFERENCING NEW TABLE AS "new_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_verses_library_changed" AFTER UPDATE ON "public"."quran_verses" REFERENCING OLD TABLE AS "old_rows" NEW TABLE AS "new_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_verses_library_removed" AFTER DELETE ON "public"."quran_verses" REFERENCING OLD TABLE AS "old_rows" FOR EACH STATEMENT EXECUTE FUNCTION "public"."library_domain_changed"();



CREATE OR REPLACE TRIGGER "quran_verses_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."quran_verses" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "quran_verses_refuse_truncate" BEFORE TRUNCATE ON "public"."quran_verses" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "quran_words_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."quran_words" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "quran_words_refuse_truncate" BEFORE TRUNCATE ON "public"."quran_words" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



CREATE OR REPLACE TRIGGER "search_overviews_record_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."search_overviews" FOR EACH ROW EXECUTE FUNCTION "public"."record_content_change"();



CREATE OR REPLACE TRIGGER "search_overviews_refuse_truncate" BEFORE TRUNCATE ON "public"."search_overviews" FOR EACH STATEMENT EXECUTE FUNCTION "public"."refuse_content_truncate"();



ALTER TABLE ONLY "public"."ai_allowance_resets"
    ADD CONSTRAINT "ai_allowance_resets_actor_fkey" FOREIGN KEY ("actor") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_allowance_resets"
    ADD CONSTRAINT "ai_allowance_resets_target_fkey" FOREIGN KEY ("target") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_chat_usage"
    ADD CONSTRAINT "ai_chat_usage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_documents"
    ADD CONSTRAINT "ai_documents_library_work_id_fkey" FOREIGN KEY ("library_work_id") REFERENCES "public"."library_works"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_documents"
    ADD CONSTRAINT "ai_documents_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "public"."ai_sources"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."ai_passages"
    ADD CONSTRAINT "ai_passages_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "public"."ai_documents"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_token_reservations"
    ADD CONSTRAINT "ai_token_reservations_day_fkey" FOREIGN KEY ("day") REFERENCES "public"."ai_service_usage"("day") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."artwork_generations"
    ADD CONSTRAINT "artwork_generations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."artwork_generations"
    ADD CONSTRAINT "artwork_generations_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "public"."artwork_prompts"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."artwork_prompts"
    ADD CONSTRAINT "artwork_prompts_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."artwork_prompts"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."community_contacts"
    ADD CONSTRAINT "community_contacts_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_contacts"
    ADD CONSTRAINT "community_contacts_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_locations"
    ADD CONSTRAINT "community_locations_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_locations"
    ADD CONSTRAINT "community_locations_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_meetups"
    ADD CONSTRAINT "community_meetups_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_meetups"
    ADD CONSTRAINT "community_meetups_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."library_resources"
    ADD CONSTRAINT "library_resources_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."library_works"("id");



ALTER TABLE ONLY "public"."library_shelves"
    ADD CONSTRAINT "library_shelves_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."library_shelves"("id");



ALTER TABLE ONLY "public"."library_text_parts"
    ADD CONSTRAINT "library_text_parts_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."library_works"("id");



ALTER TABLE ONLY "public"."library_work_authors"
    ADD CONSTRAINT "library_work_authors_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "public"."library_authors"("id");



ALTER TABLE ONLY "public"."library_work_authors"
    ADD CONSTRAINT "library_work_authors_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."library_works"("id");



ALTER TABLE ONLY "public"."library_work_topics"
    ADD CONSTRAINT "library_work_topics_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "public"."library_topics"("id");



ALTER TABLE ONLY "public"."library_work_topics"
    ADD CONSTRAINT "library_work_topics_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."library_works"("id");



ALTER TABLE ONLY "public"."library_works"
    ADD CONSTRAINT "library_works_shelf_id_fkey" FOREIGN KEY ("shelf_id") REFERENCES "public"."library_shelves"("id");



ALTER TABLE ONLY "public"."library_works"
    ADD CONSTRAINT "library_works_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "public"."ai_sources"("id");



ALTER TABLE ONLY "public"."online_communities"
    ADD CONSTRAINT "online_communities_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."online_community_contacts"
    ADD CONSTRAINT "online_community_contacts_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."online_community_contacts"
    ADD CONSTRAINT "online_community_contacts_online_id_fkey" FOREIGN KEY ("online_id") REFERENCES "public"."online_communities"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."preferences"
    ADD CONSTRAINT "preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."quran_document_blocks"
    ADD CONSTRAINT "quran_document_blocks_document_fkey" FOREIGN KEY ("document") REFERENCES "public"."quran_documents"("key") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."quran_footnotes"
    ADD CONSTRAINT "quran_footnotes_chapter_number_fkey" FOREIGN KEY ("chapter_number") REFERENCES "public"."quran_chapters"("chapter_number");



ALTER TABLE ONLY "public"."quran_footnotes"
    ADD CONSTRAINT "quran_footnotes_verse_id_fkey" FOREIGN KEY ("verse_id") REFERENCES "public"."quran_verses"("verse_id");



ALTER TABLE ONLY "public"."quran_subtitles"
    ADD CONSTRAINT "quran_subtitles_chapter_number_fkey" FOREIGN KEY ("chapter_number") REFERENCES "public"."quran_chapters"("chapter_number");



ALTER TABLE ONLY "public"."quran_subtitles"
    ADD CONSTRAINT "quran_subtitles_verse_id_fkey" FOREIGN KEY ("verse_id") REFERENCES "public"."quran_verses"("verse_id");



ALTER TABLE ONLY "public"."quran_verse_notes"
    ADD CONSTRAINT "quran_verse_notes_verse_id_fkey" FOREIGN KEY ("verse_id") REFERENCES "public"."quran_verses"("verse_id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."quran_verses"
    ADD CONSTRAINT "quran_verses_chapter_number_fkey" FOREIGN KEY ("chapter_number") REFERENCES "public"."quran_chapters"("chapter_number");



ALTER TABLE ONLY "public"."quran_words"
    ADD CONSTRAINT "quran_words_chapter_number_fkey" FOREIGN KEY ("chapter_number") REFERENCES "public"."quran_chapters"("chapter_number");



ALTER TABLE ONLY "public"."quran_words"
    ADD CONSTRAINT "quran_words_verse_id_fkey" FOREIGN KEY ("verse_id") REFERENCES "public"."quran_verses"("verse_id");



CREATE POLICY "Admins change the sources" ON "public"."ai_sources" FOR UPDATE TO "authenticated" USING (( SELECT "public"."has_role"('admin'::"public"."app_role") AS "has_role")) WITH CHECK (( SELECT "public"."has_role"('admin'::"public"."app_role") AS "has_role"));



CREATE POLICY "Admins edit ai prompts" ON "public"."ai_prompts" FOR UPDATE TO "authenticated" USING (( SELECT "public"."has_role"('admin'::"public"."app_role") AS "has_role")) WITH CHECK (( SELECT "public"."has_role"('admin'::"public"."app_role") AS "has_role"));



CREATE POLICY "Admins read role changes" ON "public"."role_changes" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('admin'::"public"."app_role") AS "has_role"));



CREATE POLICY "Admins turn documents on and off" ON "public"."ai_documents" FOR UPDATE TO "authenticated" USING (( SELECT "public"."has_role"('admin'::"public"."app_role") AS "has_role")) WITH CHECK (( SELECT "public"."has_role"('admin'::"public"."app_role") AS "has_role"));



CREATE POLICY "Chapters are public to read" ON "public"."quran_chapters" FOR SELECT USING (true);



CREATE POLICY "Developers edit artwork prompts" ON "public"."artwork_prompts" FOR UPDATE TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role")) WITH CHECK (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read ai prompts" ON "public"."ai_prompts" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read allowance resets" ON "public"."ai_allowance_resets" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read artwork prompts" ON "public"."artwork_prompts" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read artwork runs" ON "public"."artwork_generations" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read content changes" ON "public"."content_changes" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read every profile" ON "public"."profiles" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read the documents" ON "public"."ai_documents" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read the index runs" ON "public"."ai_runs" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read the passages" ON "public"."ai_passages" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read the runs" ON "public"."quran_suggestion_runs" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Developers read the sources" ON "public"."ai_sources" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('developer'::"public"."app_role") AS "has_role"));



CREATE POLICY "Document blocks are public to read" ON "public"."quran_document_blocks" FOR SELECT USING (true);



CREATE POLICY "Document figures are public to read" ON "public"."quran_document_figures" FOR SELECT USING (true);



CREATE POLICY "Documents are public to read" ON "public"."quran_documents" FOR SELECT USING (true);



CREATE POLICY "Footnotes are public to read" ON "public"."quran_footnotes" FOR SELECT USING (true);



CREATE POLICY "Keepers read contacts" ON "public"."contacts" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role"));



CREATE POLICY "Keepers read locations" ON "public"."locations" FOR SELECT TO "authenticated" USING (("public"."has_role"('contributor'::"public"."app_role") OR (EXISTS ( SELECT 1
   FROM ("public"."community_locations" "cl"
     JOIN "public"."communities" "c" ON (("c"."id" = "cl"."community_id")))
  WHERE (("cl"."location_id" = "locations"."id") AND "c"."published")))));



CREATE POLICY "Media are public to read" ON "public"."media" FOR SELECT USING (true);



CREATE POLICY "Members read AI allowances" ON "public"."ai_limits" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Members read communities" ON "public"."communities" FOR SELECT TO "authenticated" USING (("published" OR ( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role") OR ("id" = ( SELECT "p"."community_id"
   FROM "public"."profiles" "p"
  WHERE ("p"."id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Members read community contacts" ON "public"."community_contacts" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role"));



CREATE POLICY "Members read community locations" ON "public"."community_locations" FOR SELECT TO "authenticated" USING ((( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role") OR (EXISTS ( SELECT 1
   FROM "public"."communities" "c"
  WHERE (("c"."id" = "community_locations"."community_id") AND "c"."published")))));



CREATE POLICY "Members read meetups" ON "public"."community_meetups" FOR SELECT TO "authenticated" USING ((( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role") OR (EXISTS ( SELECT 1
   FROM "public"."communities" "c"
  WHERE (("c"."id" = "community_meetups"."community_id") AND "c"."published")))));



CREATE POLICY "Members read online communities" ON "public"."online_communities" FOR SELECT TO "authenticated" USING (("published" OR ( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role")));



CREATE POLICY "Members read online contacts" ON "public"."online_community_contacts" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role"));



CREATE POLICY "Members read their own chat usage" ON "public"."ai_chat_usage" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Members read their own preferences" ON "public"."preferences" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Members read their own profile" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Newsletters are public to read" ON "public"."newsletters" FOR SELECT USING (true);



CREATE POLICY "Readers see authors in use" ON "public"."library_authors" FOR SELECT TO "authenticated", "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."library_work_authors" "m"
  WHERE (("m"."author_id" = "library_authors"."id") AND "public"."library_work_visible"("m"."work_id")))));



CREATE POLICY "Readers see available Quran overview sources" ON "public"."quran_overviews" FOR SELECT TO "authenticated", "anon" USING ("public"."library_sources_visible"("sources"));



CREATE POLICY "Readers see available search overview sources" ON "public"."search_overviews" FOR SELECT TO "authenticated", "anon" USING ("public"."library_sources_visible"("sources"));



CREATE POLICY "Readers see contacts of what is published" ON "public"."contacts" FOR SELECT TO "anon" USING (((EXISTS ( SELECT 1
   FROM ("public"."community_contacts" "cc"
     JOIN "public"."communities" "c" ON (("c"."id" = "cc"."community_id")))
  WHERE (("cc"."contact_id" = "contacts"."id") AND "c"."published"))) OR (EXISTS ( SELECT 1
   FROM ("public"."online_community_contacts" "oc"
     JOIN "public"."online_communities" "o" ON (("o"."id" = "oc"."online_id")))
  WHERE (("oc"."contact_id" = "contacts"."id") AND "o"."published")))));



CREATE POLICY "Readers see published communities" ON "public"."communities" FOR SELECT TO "anon" USING ("published");



CREATE POLICY "Readers see published community contacts" ON "public"."community_contacts" FOR SELECT TO "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."communities" "c"
  WHERE (("c"."id" = "community_contacts"."community_id") AND "c"."published"))));



CREATE POLICY "Readers see published community locations" ON "public"."community_locations" FOR SELECT TO "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."communities" "c"
  WHERE (("c"."id" = "community_locations"."community_id") AND "c"."published"))));



CREATE POLICY "Readers see published credits" ON "public"."library_work_authors" FOR SELECT TO "authenticated", "anon" USING ("public"."library_work_visible"("work_id"));



CREATE POLICY "Readers see published files" ON "public"."library_resources" FOR SELECT TO "authenticated", "anon" USING ("public"."library_work_visible"("work_id"));



CREATE POLICY "Readers see published locations" ON "public"."locations" FOR SELECT TO "anon" USING ((EXISTS ( SELECT 1
   FROM ("public"."community_locations" "cl"
     JOIN "public"."communities" "c" ON (("c"."id" = "cl"."community_id")))
  WHERE (("cl"."location_id" = "locations"."id") AND "c"."published"))));



CREATE POLICY "Readers see published meetups" ON "public"."community_meetups" FOR SELECT TO "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."communities" "c"
  WHERE (("c"."id" = "community_meetups"."community_id") AND "c"."published"))));



CREATE POLICY "Readers see published online communities" ON "public"."online_communities" FOR SELECT TO "anon" USING ("published");



CREATE POLICY "Readers see published online contacts" ON "public"."online_community_contacts" FOR SELECT TO "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."online_communities" "o"
  WHERE (("o"."id" = "online_community_contacts"."online_id") AND "o"."published"))));



CREATE POLICY "Readers see published text" ON "public"."library_text_parts" FOR SELECT TO "authenticated", "anon" USING ("public"."library_work_visible"("work_id"));



CREATE POLICY "Readers see published topics" ON "public"."library_work_topics" FOR SELECT TO "authenticated", "anon" USING ("public"."library_work_visible"("work_id"));



CREATE POLICY "Readers see published works" ON "public"."library_works" FOR SELECT TO "authenticated", "anon" USING ((("status" = 'published'::"text") AND ("access" = 'public'::"text")));



CREATE POLICY "Readers see the shelves" ON "public"."library_shelves" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "Readers see topics in use" ON "public"."library_topics" FOR SELECT TO "authenticated", "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."library_work_topics" "m"
  WHERE (("m"."topic_id" = "library_topics"."id") AND "public"."library_work_visible"("m"."work_id")))));



CREATE POLICY "Staff read Library records" ON "public"."library_authors" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role"));



CREATE POLICY "Staff read Library records" ON "public"."library_resources" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role"));



CREATE POLICY "Staff read Library records" ON "public"."library_text_parts" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role"));



CREATE POLICY "Staff read Library records" ON "public"."library_topics" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role"));



CREATE POLICY "Staff read Library records" ON "public"."library_work_authors" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role"));



CREATE POLICY "Staff read Library records" ON "public"."library_work_topics" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role"));



CREATE POLICY "Staff read Library records" ON "public"."library_works" FOR SELECT TO "authenticated" USING (( SELECT "public"."has_role"('contributor'::"public"."app_role") AS "has_role"));



CREATE POLICY "Subtitles are public to read" ON "public"."quran_subtitles" FOR SELECT USING (true);



CREATE POLICY "Suggestions are public to read" ON "public"."quran_suggestions" FOR SELECT USING (true);



CREATE POLICY "Verse notes are public to read" ON "public"."quran_verse_notes" FOR SELECT USING (true);



CREATE POLICY "Verses are public to read" ON "public"."quran_verses" FOR SELECT USING (true);



CREATE POLICY "Words are public to read" ON "public"."quran_words" FOR SELECT USING (true);



ALTER TABLE "public"."ai_allowance_resets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_chat_usage" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_documents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_limits" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_overview_usage" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_passages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_prompts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_service_usage" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_sources" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_token_reservations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."artwork_generations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."artwork_prompts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."communities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."community_contacts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."community_locations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."community_meetups" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contacts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."content_changes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."library_authors" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."library_resources" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."library_shelves" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."library_text_parts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."library_topics" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."library_work_authors" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."library_work_topics" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."library_works" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."locations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."media" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."newsletters" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."online_communities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."online_community_contacts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."preferences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_chapters" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_document_blocks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_document_figures" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_documents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_footnotes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_overviews" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_subtitles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_suggestion_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_suggestions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_verse_notes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_verses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."quran_words" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."role_changes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."search_overviews" ENABLE ROW LEVEL SECURITY;






GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";


































































































































































































































































































































































































































































































































































GRANT ALL ON TABLE "public"."profiles" TO "service_role";
GRANT SELECT ON TABLE "public"."profiles" TO "authenticated";



REVOKE ALL ON FUNCTION "public"."account_name"("p" "public"."profiles") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."account_name"("p" "public"."profiles") TO "service_role";



REVOKE ALL ON FUNCTION "public"."add_library_resource"("p_work" "uuid", "p_revision" integer, "p_data" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."add_library_resource"("p_work" "uuid", "p_revision" integer, "p_data" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."add_library_resource"("p_work" "uuid", "p_revision" integer, "p_data" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."ai_chat_allowance"("p_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."ai_chat_allowance"("p_user" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."ai_chat_allowance"("p_user" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."ai_library_makeup"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."ai_library_makeup"() TO "service_role";
GRANT ALL ON FUNCTION "public"."ai_library_makeup"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."ai_library_shelves"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."ai_library_shelves"() TO "service_role";
GRANT ALL ON FUNCTION "public"."ai_library_shelves"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."ai_limit_settings"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."ai_limit_settings"() TO "service_role";
GRANT ALL ON FUNCTION "public"."ai_limit_settings"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."arabic_form"("word" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arabic_form"("word" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."arabic_form"("word" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arabic_form"("word" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."community_history"("c" "text", "max_rows" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."community_history"("c" "text", "max_rows" integer) TO "service_role";
GRANT ALL ON FUNCTION "public"."community_history"("c" "text", "max_rows" integer) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."document_plain"("v" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."document_plain"("v" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."document_plain"("v" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."document_plain"("v" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."finish_ai_chat"("p_subject" "text", "p_request" "uuid", "p_refund" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."finish_ai_chat"("p_subject" "text", "p_request" "uuid", "p_refund" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."guard_role_rank"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."guard_role_rank"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_user_email"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_user_email"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_user_providers"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_user_providers"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."has_role"("minimum" "public"."app_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."has_role"("minimum" "public"."app_role") TO "service_role";
GRANT ALL ON FUNCTION "public"."has_role"("minimum" "public"."app_role") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."import_library_work"("p_source" "text", "p_key" "text", "p_data" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."import_library_work"("p_source" "text", "p_key" "text", "p_data" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."keep_an_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."keep_an_admin"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."library_counts"("p_query" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."library_counts"("p_query" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."library_counts"("p_query" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."library_counts"("p_query" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."library_credit"("p_work" "uuid", "p_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."library_credit"("p_work" "uuid", "p_name" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."library_credit_line"("p_work" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."library_credit_line"("p_work" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."library_credit_line"("p_work" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."library_credit_line"("p_work" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."library_document_allowed"("p_document" "uuid", "p_private" boolean, "p_work" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."library_document_allowed"("p_document" "uuid", "p_private" boolean, "p_work" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."library_domain_changed"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."library_domain_changed"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."library_slug"("p_text" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."library_slug"("p_text" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."library_sources_visible"("p_sources" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."library_sources_visible"("p_sources" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."library_sources_visible"("p_sources" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."library_sources_visible"("p_sources" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."library_touch"("p_work" "uuid", "p_revision" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."library_touch"("p_work" "uuid", "p_revision" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."library_work_visible"("p_work" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."library_work_visible"("p_work" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."library_work_visible"("p_work" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."library_work_visible"("p_work" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."link_contact"("community" "text", "contact" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."link_contact"("community" "text", "contact" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."link_contact"("community" "text", "contact" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."link_location"("community" "text", "location" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."link_location"("community" "text", "location" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."link_location"("community" "text", "location" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."link_online_contact"("online" "text", "contact" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."link_online_contact"("online" "text", "contact" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."link_online_contact"("online" "text", "contact" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."my_ai_allowance"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."my_ai_allowance"() TO "service_role";
GRANT ALL ON FUNCTION "public"."my_ai_allowance"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."passage_source"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."passage_source"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."quran_chapter_words"("chapter" integer, "only_verse" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."quran_chapter_words"("chapter" integer, "only_verse" integer) TO "service_role";
GRANT ALL ON FUNCTION "public"."quran_chapter_words"("chapter" integer, "only_verse" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."quran_chapter_words"("chapter" integer, "only_verse" integer) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."quran_root"("root" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."quran_root"("root" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."quran_root"("root" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."quran_root"("root" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."quran_root_verses"("root" "text", "form" "text", "translation" "text", "skip" integer, "max_rows" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."quran_root_verses"("root" "text", "form" "text", "translation" "text", "skip" integer, "max_rows" integer) TO "service_role";
GRANT ALL ON FUNCTION "public"."quran_root_verses"("root" "text", "form" "text", "translation" "text", "skip" integer, "max_rows" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."quran_root_verses"("root" "text", "form" "text", "translation" "text", "skip" integer, "max_rows" integer) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."record_content_change"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_content_change"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."record_role_change"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_role_change"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."refuse_content_truncate"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."refuse_content_truncate"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."remove_community"("id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_community"("id" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."remove_community"("id" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."remove_contact"("id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_contact"("id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."remove_contact"("id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."remove_library_author"("p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_library_author"("p_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."remove_library_author"("p_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."remove_library_part"("p_work" "uuid", "p_revision" integer, "p_position" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_library_part"("p_work" "uuid", "p_revision" integer, "p_position" integer) TO "service_role";
GRANT ALL ON FUNCTION "public"."remove_library_part"("p_work" "uuid", "p_revision" integer, "p_position" integer) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."remove_library_resource"("p_work" "uuid", "p_revision" integer, "p_resource" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_library_resource"("p_work" "uuid", "p_revision" integer, "p_resource" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."remove_library_resource"("p_work" "uuid", "p_revision" integer, "p_resource" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."remove_library_shelf"("p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_library_shelf"("p_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."remove_library_shelf"("p_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."remove_library_topic"("p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_library_topic"("p_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."remove_library_topic"("p_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."remove_library_work"("p_work" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_library_work"("p_work" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."remove_library_work"("p_work" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."remove_location"("id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_location"("id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."remove_location"("id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."remove_online_community"("id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_online_community"("id" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."remove_online_community"("id" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."reorder_library_shelves"("p_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reorder_library_shelves"("p_ids" "uuid"[]) TO "service_role";
GRANT ALL ON FUNCTION "public"."reorder_library_shelves"("p_ids" "uuid"[]) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."reorder_library_works"("p_shelf" "uuid", "p_ids" "uuid"[], "p_from" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reorder_library_works"("p_shelf" "uuid", "p_ids" "uuid"[], "p_from" integer) TO "service_role";
GRANT ALL ON FUNCTION "public"."reorder_library_works"("p_shelf" "uuid", "p_ids" "uuid"[], "p_from" integer) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."reorder_online_communities"("ids" "text"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reorder_online_communities"("ids" "text"[]) TO "service_role";
GRANT ALL ON FUNCTION "public"."reorder_online_communities"("ids" "text"[]) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."replace_library_text"("p_work" "uuid", "p_revision" integer, "p_parts" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."replace_library_text"("p_work" "uuid", "p_revision" integer, "p_parts" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."replace_library_text"("p_work" "uuid", "p_revision" integer, "p_parts" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."replace_quran_suggestions"("batch" "jsonb", "expected" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."replace_quran_suggestions"("batch" "jsonb", "expected" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."reserve_ai_chat"("p_subject" "text", "p_user" "uuid", "p_deep" boolean, "p_request" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reserve_ai_chat"("p_subject" "text", "p_user" "uuid", "p_deep" boolean, "p_request" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."reserve_ai_tokens"("p_id" "uuid", "p_tokens" bigint, "p_pool" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reserve_ai_tokens"("p_id" "uuid", "p_tokens" bigint, "p_pool" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."reset_ai_allowances"("p_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reset_ai_allowances"("p_user" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."reset_ai_allowances"("p_user" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."return_ai_service_allowance"("p_allowance" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."return_ai_service_allowance"("p_allowance" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."role_rank"("r" "public"."app_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."role_rank"("r" "public"."app_role") TO "service_role";
GRANT ALL ON FUNCTION "public"."role_rank"("r" "public"."app_role") TO "anon";
GRANT ALL ON FUNCTION "public"."role_rank"("r" "public"."app_role") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_ai_limits"("p_patch" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_ai_limits"("p_patch" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."save_ai_limits"("p_patch" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_community"("id" "text", "patch" "jsonb", "fresh" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_community"("id" "text", "patch" "jsonb", "fresh" boolean) TO "service_role";
GRANT ALL ON FUNCTION "public"."save_community"("id" "text", "patch" "jsonb", "fresh" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_contact"("community" "text", "patch" "jsonb", "id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_contact"("community" "text", "patch" "jsonb", "id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."save_contact"("community" "text", "patch" "jsonb", "id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_library_author"("p_id" "uuid", "p_revision" integer, "p_name" "text", "p_slug" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_library_author"("p_id" "uuid", "p_revision" integer, "p_name" "text", "p_slug" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."save_library_author"("p_id" "uuid", "p_revision" integer, "p_name" "text", "p_slug" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_library_part"("p_work" "uuid", "p_revision" integer, "p_position" integer, "p_data" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_library_part"("p_work" "uuid", "p_revision" integer, "p_position" integer, "p_data" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."save_library_part"("p_work" "uuid", "p_revision" integer, "p_position" integer, "p_data" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_library_shelf"("p_id" "uuid", "p_revision" integer, "p_data" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_library_shelf"("p_id" "uuid", "p_revision" integer, "p_data" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."save_library_shelf"("p_id" "uuid", "p_revision" integer, "p_data" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_library_topic"("p_id" "uuid", "p_revision" integer, "p_title" "text", "p_slug" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_library_topic"("p_id" "uuid", "p_revision" integer, "p_title" "text", "p_slug" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."save_library_topic"("p_id" "uuid", "p_revision" integer, "p_title" "text", "p_slug" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_library_work"("p_work" "uuid", "p_revision" integer, "p_data" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_library_work"("p_work" "uuid", "p_revision" integer, "p_data" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."save_library_work"("p_work" "uuid", "p_revision" integer, "p_data" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_location"("community" "text", "patch" "jsonb", "id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_location"("community" "text", "patch" "jsonb", "id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."save_location"("community" "text", "patch" "jsonb", "id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_meetup"("community" "text", "patch" "jsonb", "id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_meetup"("community" "text", "patch" "jsonb", "id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."save_meetup"("community" "text", "patch" "jsonb", "id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_online_community"("id" "text", "patch" "jsonb", "fresh" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_online_community"("id" "text", "patch" "jsonb", "fresh" boolean) TO "service_role";
GRANT ALL ON FUNCTION "public"."save_online_community"("id" "text", "patch" "jsonb", "fresh" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."save_online_contact"("online" "text", "patch" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_online_contact"("online" "text", "patch" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."save_online_contact"("online" "text", "patch" "jsonb") TO "authenticated";






REVOKE ALL ON FUNCTION "public"."search_fold"("t" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."search_fold"("t" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."search_fold"("t" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."search_fold"("t" "text") TO "authenticated";






REVOKE ALL ON FUNCTION "public"."search_quran"("words" "text"[], "phrase" "text", "translation" "text", "segment" "text", "only_chapter" integer, "max_rows" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."search_quran"("words" "text"[], "phrase" "text", "translation" "text", "segment" "text", "only_chapter" integer, "max_rows" integer) TO "service_role";
GRANT ALL ON FUNCTION "public"."search_quran"("words" "text"[], "phrase" "text", "translation" "text", "segment" "text", "only_chapter" integer, "max_rows" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."search_quran"("words" "text"[], "phrase" "text", "translation" "text", "segment" "text", "only_chapter" integer, "max_rows" integer) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."search_quran_documents"("words" "text"[], "phrase" "text", "max_rows" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."search_quran_documents"("words" "text"[], "phrase" "text", "max_rows" integer) TO "service_role";
GRANT ALL ON FUNCTION "public"."search_quran_documents"("words" "text"[], "phrase" "text", "max_rows" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."search_quran_documents"("words" "text"[], "phrase" "text", "max_rows" integer) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_display_name"("name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_display_name"("name" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."set_display_name"("name" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_library_ai_preface"("p_work" "uuid", "p_revision" integer, "p_text" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_library_ai_preface"("p_work" "uuid", "p_revision" integer, "p_text" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."set_library_ai_preface"("p_work" "uuid", "p_revision" integer, "p_text" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_library_author"("p_work" "uuid", "p_author" "uuid", "p_link" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_library_author"("p_work" "uuid", "p_author" "uuid", "p_link" boolean) TO "service_role";
GRANT ALL ON FUNCTION "public"."set_library_author"("p_work" "uuid", "p_author" "uuid", "p_link" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_library_author_role"("p_work" "uuid", "p_author" "uuid", "p_role" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_library_author_role"("p_work" "uuid", "p_author" "uuid", "p_role" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."set_library_author_role"("p_work" "uuid", "p_author" "uuid", "p_role" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_library_publication"("p_work" "uuid", "p_revision" integer, "p_status" "text", "p_access" "text", "p_ai_allowed" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_library_publication"("p_work" "uuid", "p_revision" integer, "p_status" "text", "p_access" "text", "p_ai_allowed" boolean) TO "service_role";
GRANT ALL ON FUNCTION "public"."set_library_publication"("p_work" "uuid", "p_revision" integer, "p_status" "text", "p_access" "text", "p_ai_allowed" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_library_shelf_ai"("p_shelf" "uuid", "p_enabled" boolean, "p_weight" numeric, "p_inherit" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_library_shelf_ai"("p_shelf" "uuid", "p_enabled" boolean, "p_weight" numeric, "p_inherit" boolean) TO "service_role";
GRANT ALL ON FUNCTION "public"."set_library_shelf_ai"("p_shelf" "uuid", "p_enabled" boolean, "p_weight" numeric, "p_inherit" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_library_topic"("p_work" "uuid", "p_topic" "uuid", "p_link" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_library_topic"("p_work" "uuid", "p_topic" "uuid", "p_link" boolean) TO "service_role";
GRANT ALL ON FUNCTION "public"."set_library_topic"("p_work" "uuid", "p_topic" "uuid", "p_link" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_member"("target" "uuid", "patch" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_member"("target" "uuid", "patch" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."set_member"("target" "uuid", "patch" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_preference"("key" "text", "value" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_preference"("key" "text", "value" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."set_preference"("key" "text", "value" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_religion"("religion" "text", "affirmed" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_religion"("religion" "text", "affirmed" boolean) TO "service_role";
GRANT ALL ON FUNCTION "public"."set_religion"("religion" "text", "affirmed" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_role"("target_email" "text", "new_role" "public"."app_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_role"("target_email" "text", "new_role" "public"."app_role") TO "service_role";



REVOKE ALL ON FUNCTION "public"."settle_ai_tokens"("p_id" "uuid", "p_tokens" bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."settle_ai_tokens"("p_id" "uuid", "p_tokens" bigint) TO "service_role";



REVOKE ALL ON FUNCTION "public"."short_name"("full_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."short_name"("full_name" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."take_ai_overview"("p_subject" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."take_ai_overview"("p_subject" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."take_ai_service_allowance"("p_allowance" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."take_ai_service_allowance"("p_allowance" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."team"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."team"() TO "service_role";
GRANT ALL ON FUNCTION "public"."team"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."touch_updated_at"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."touch_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."unlink_contact"("community" "text", "contact" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."unlink_contact"("community" "text", "contact" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."unlink_contact"("community" "text", "contact" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."unlink_location"("community" "text", "location" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."unlink_location"("community" "text", "location" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."unlink_location"("community" "text", "location" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."unlink_online_contact"("online" "text", "contact" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."unlink_online_contact"("online" "text", "contact" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."unlink_online_contact"("online" "text", "contact" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."uuid7"("at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."uuid7"("at" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."viewer_role"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."viewer_role"() TO "service_role";
GRANT ALL ON FUNCTION "public"."viewer_role"() TO "authenticated";







































GRANT ALL ON TABLE "public"."ai_allowance_resets" TO "service_role";
GRANT SELECT ON TABLE "public"."ai_allowance_resets" TO "authenticated";



GRANT ALL ON TABLE "public"."ai_chat_usage" TO "service_role";
GRANT SELECT ON TABLE "public"."ai_chat_usage" TO "authenticated";



GRANT ALL ON TABLE "public"."ai_documents" TO "service_role";
GRANT SELECT ON TABLE "public"."ai_documents" TO "authenticated";



GRANT UPDATE("enabled") ON TABLE "public"."ai_documents" TO "authenticated";



GRANT ALL ON TABLE "public"."ai_limits" TO "service_role";
GRANT SELECT ON TABLE "public"."ai_limits" TO "authenticated";
GRANT SELECT ON TABLE "public"."ai_limits" TO "drift_reader";



GRANT ALL ON TABLE "public"."ai_overview_usage" TO "service_role";



GRANT ALL ON TABLE "public"."ai_passages" TO "service_role";
GRANT SELECT ON TABLE "public"."ai_passages" TO "authenticated";



GRANT ALL ON TABLE "public"."ai_prompts" TO "service_role";
GRANT SELECT ON TABLE "public"."ai_prompts" TO "authenticated";
GRANT SELECT ON TABLE "public"."ai_prompts" TO "drift_reader";



GRANT UPDATE("body") ON TABLE "public"."ai_prompts" TO "authenticated";



GRANT ALL ON TABLE "public"."ai_runs" TO "service_role";
GRANT SELECT ON TABLE "public"."ai_runs" TO "authenticated";



GRANT ALL ON TABLE "public"."ai_service_usage" TO "service_role";



GRANT ALL ON TABLE "public"."ai_source_summary" TO "service_role";
GRANT SELECT ON TABLE "public"."ai_source_summary" TO "authenticated";



GRANT ALL ON TABLE "public"."ai_sources" TO "service_role";
GRANT SELECT ON TABLE "public"."ai_sources" TO "authenticated";
GRANT SELECT ON TABLE "public"."ai_sources" TO "drift_reader";



GRANT UPDATE("enabled") ON TABLE "public"."ai_sources" TO "authenticated";



GRANT ALL ON TABLE "public"."ai_token_reservations" TO "service_role";



GRANT ALL ON TABLE "public"."artwork_generations" TO "service_role";
GRANT SELECT ON TABLE "public"."artwork_generations" TO "authenticated";



GRANT ALL ON TABLE "public"."artwork_prompts" TO "service_role";
GRANT SELECT ON TABLE "public"."artwork_prompts" TO "authenticated";
GRANT SELECT ON TABLE "public"."artwork_prompts" TO "drift_reader";



GRANT UPDATE("body") ON TABLE "public"."artwork_prompts" TO "authenticated";



GRANT ALL ON TABLE "public"."communities" TO "service_role";
GRANT SELECT ON TABLE "public"."communities" TO "anon";
GRANT SELECT ON TABLE "public"."communities" TO "authenticated";
GRANT SELECT ON TABLE "public"."communities" TO "drift_reader";



GRANT ALL ON TABLE "public"."community_contacts" TO "service_role";
GRANT SELECT ON TABLE "public"."community_contacts" TO "anon";
GRANT SELECT ON TABLE "public"."community_contacts" TO "authenticated";
GRANT SELECT ON TABLE "public"."community_contacts" TO "drift_reader";



GRANT ALL ON TABLE "public"."community_locations" TO "service_role";
GRANT SELECT ON TABLE "public"."community_locations" TO "anon";
GRANT SELECT ON TABLE "public"."community_locations" TO "authenticated";
GRANT SELECT ON TABLE "public"."community_locations" TO "drift_reader";



GRANT ALL ON TABLE "public"."community_meetups" TO "service_role";
GRANT SELECT ON TABLE "public"."community_meetups" TO "anon";
GRANT SELECT ON TABLE "public"."community_meetups" TO "authenticated";
GRANT SELECT ON TABLE "public"."community_meetups" TO "drift_reader";



GRANT ALL ON TABLE "public"."contacts" TO "service_role";
GRANT SELECT ON TABLE "public"."contacts" TO "authenticated";
GRANT SELECT ON TABLE "public"."contacts" TO "drift_reader";



GRANT SELECT("id") ON TABLE "public"."contacts" TO "anon";



GRANT SELECT("phone") ON TABLE "public"."contacts" TO "anon";



GRANT SELECT("email") ON TABLE "public"."contacts" TO "anon";



GRANT SELECT("instagram") ON TABLE "public"."contacts" TO "anon";



GRANT SELECT("discord") ON TABLE "public"."contacts" TO "anon";



GRANT SELECT("created_at") ON TABLE "public"."contacts" TO "anon";



GRANT SELECT("updated_at") ON TABLE "public"."contacts" TO "anon";



GRANT SELECT("short_name") ON TABLE "public"."contacts" TO "anon";



GRANT ALL ON TABLE "public"."content_changes" TO "service_role";
GRANT SELECT ON TABLE "public"."content_changes" TO "authenticated";



GRANT ALL ON TABLE "public"."library_authors" TO "service_role";
GRANT SELECT ON TABLE "public"."library_authors" TO "anon";
GRANT SELECT ON TABLE "public"."library_authors" TO "authenticated";
GRANT SELECT ON TABLE "public"."library_authors" TO "drift_reader";



GRANT ALL ON TABLE "public"."library_resources" TO "service_role";
GRANT SELECT ON TABLE "public"."library_resources" TO "anon";
GRANT SELECT ON TABLE "public"."library_resources" TO "authenticated";
GRANT SELECT ON TABLE "public"."library_resources" TO "drift_reader";



GRANT ALL ON TABLE "public"."library_shelves" TO "service_role";
GRANT SELECT ON TABLE "public"."library_shelves" TO "anon";
GRANT SELECT ON TABLE "public"."library_shelves" TO "authenticated";
GRANT SELECT ON TABLE "public"."library_shelves" TO "drift_reader";



GRANT ALL ON TABLE "public"."library_work_authors" TO "service_role";
GRANT SELECT ON TABLE "public"."library_work_authors" TO "anon";
GRANT SELECT ON TABLE "public"."library_work_authors" TO "authenticated";
GRANT SELECT ON TABLE "public"."library_work_authors" TO "drift_reader";



GRANT ALL ON TABLE "public"."library_work_topics" TO "service_role";
GRANT SELECT ON TABLE "public"."library_work_topics" TO "anon";
GRANT SELECT ON TABLE "public"."library_work_topics" TO "authenticated";
GRANT SELECT ON TABLE "public"."library_work_topics" TO "drift_reader";



GRANT ALL ON TABLE "public"."library_works" TO "service_role";
GRANT SELECT ON TABLE "public"."library_works" TO "anon";
GRANT SELECT ON TABLE "public"."library_works" TO "authenticated";
GRANT SELECT ON TABLE "public"."library_works" TO "drift_reader";



GRANT ALL ON TABLE "public"."library_catalog" TO "service_role";
GRANT SELECT ON TABLE "public"."library_catalog" TO "anon";
GRANT SELECT ON TABLE "public"."library_catalog" TO "authenticated";



GRANT ALL ON TABLE "public"."library_text_parts" TO "service_role";
GRANT SELECT ON TABLE "public"."library_text_parts" TO "anon";
GRANT SELECT ON TABLE "public"."library_text_parts" TO "authenticated";
GRANT SELECT ON TABLE "public"."library_text_parts" TO "drift_reader";



GRANT ALL ON TABLE "public"."library_topics" TO "service_role";
GRANT SELECT ON TABLE "public"."library_topics" TO "anon";
GRANT SELECT ON TABLE "public"."library_topics" TO "authenticated";
GRANT SELECT ON TABLE "public"."library_topics" TO "drift_reader";



GRANT ALL ON TABLE "public"."locations" TO "service_role";
GRANT SELECT ON TABLE "public"."locations" TO "anon";
GRANT SELECT ON TABLE "public"."locations" TO "authenticated";
GRANT SELECT ON TABLE "public"."locations" TO "drift_reader";



GRANT ALL ON TABLE "public"."media" TO "service_role";
GRANT SELECT ON TABLE "public"."media" TO "anon";
GRANT SELECT ON TABLE "public"."media" TO "authenticated";
GRANT SELECT ON TABLE "public"."media" TO "drift_reader";



GRANT ALL ON TABLE "public"."newsletters" TO "service_role";
GRANT SELECT ON TABLE "public"."newsletters" TO "anon";
GRANT SELECT ON TABLE "public"."newsletters" TO "authenticated";
GRANT SELECT ON TABLE "public"."newsletters" TO "drift_reader";



GRANT ALL ON TABLE "public"."online_communities" TO "service_role";
GRANT SELECT ON TABLE "public"."online_communities" TO "anon";
GRANT SELECT ON TABLE "public"."online_communities" TO "authenticated";
GRANT SELECT ON TABLE "public"."online_communities" TO "drift_reader";



GRANT ALL ON TABLE "public"."online_community_contacts" TO "service_role";
GRANT SELECT ON TABLE "public"."online_community_contacts" TO "anon";
GRANT SELECT ON TABLE "public"."online_community_contacts" TO "authenticated";
GRANT SELECT ON TABLE "public"."online_community_contacts" TO "drift_reader";



GRANT ALL ON TABLE "public"."preferences" TO "service_role";
GRANT SELECT ON TABLE "public"."preferences" TO "authenticated";



GRANT ALL ON TABLE "public"."quran_chapters" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_chapters" TO "anon";
GRANT SELECT ON TABLE "public"."quran_chapters" TO "authenticated";
GRANT SELECT ON TABLE "public"."quran_chapters" TO "drift_reader";



GRANT ALL ON TABLE "public"."quran_document_blocks" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_document_blocks" TO "anon";
GRANT SELECT ON TABLE "public"."quran_document_blocks" TO "authenticated";
GRANT SELECT ON TABLE "public"."quran_document_blocks" TO "drift_reader";



GRANT ALL ON TABLE "public"."quran_document_figures" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_document_figures" TO "anon";
GRANT SELECT ON TABLE "public"."quran_document_figures" TO "authenticated";
GRANT SELECT ON TABLE "public"."quran_document_figures" TO "drift_reader";



GRANT ALL ON TABLE "public"."quran_documents" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_documents" TO "anon";
GRANT SELECT ON TABLE "public"."quran_documents" TO "authenticated";
GRANT SELECT ON TABLE "public"."quran_documents" TO "drift_reader";



GRANT ALL ON TABLE "public"."quran_footnotes" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_footnotes" TO "anon";
GRANT SELECT ON TABLE "public"."quran_footnotes" TO "authenticated";
GRANT SELECT ON TABLE "public"."quran_footnotes" TO "drift_reader";



GRANT ALL ON TABLE "public"."quran_overviews" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_overviews" TO "anon";
GRANT SELECT ON TABLE "public"."quran_overviews" TO "authenticated";
GRANT SELECT ON TABLE "public"."quran_overviews" TO "drift_reader";



GRANT ALL ON TABLE "public"."quran_subtitles" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_subtitles" TO "anon";
GRANT SELECT ON TABLE "public"."quran_subtitles" TO "authenticated";
GRANT SELECT ON TABLE "public"."quran_subtitles" TO "drift_reader";



GRANT ALL ON TABLE "public"."quran_suggestion_runs" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_suggestion_runs" TO "authenticated";



GRANT ALL ON TABLE "public"."quran_suggestions" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_suggestions" TO "anon";
GRANT SELECT ON TABLE "public"."quran_suggestions" TO "authenticated";



GRANT ALL ON TABLE "public"."quran_verse_notes" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_verse_notes" TO "anon";
GRANT SELECT ON TABLE "public"."quran_verse_notes" TO "authenticated";
GRANT SELECT ON TABLE "public"."quran_verse_notes" TO "drift_reader";



GRANT ALL ON TABLE "public"."quran_verses" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_verses" TO "anon";
GRANT SELECT ON TABLE "public"."quran_verses" TO "authenticated";
GRANT SELECT ON TABLE "public"."quran_verses" TO "drift_reader";



GRANT ALL ON TABLE "public"."quran_words" TO "service_role";
GRANT SELECT ON TABLE "public"."quran_words" TO "anon";
GRANT SELECT ON TABLE "public"."quran_words" TO "authenticated";
GRANT SELECT ON TABLE "public"."quran_words" TO "drift_reader";



GRANT ALL ON TABLE "public"."role_changes" TO "service_role";
GRANT SELECT ON TABLE "public"."role_changes" TO "authenticated";



GRANT ALL ON TABLE "public"."search_overviews" TO "service_role";
GRANT SELECT ON TABLE "public"."search_overviews" TO "anon";
GRANT SELECT ON TABLE "public"."search_overviews" TO "authenticated";
GRANT SELECT ON TABLE "public"."search_overviews" TO "drift_reader";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
































-- The searches are the service role's alone: they are security definer and return passage text
-- the tables' own policies keep from readers. pg_dump writes no privileges for them, and a
-- function is born executable by PUBLIC whatever the schema's defaults say.
REVOKE ALL ON FUNCTION "public"."search_ai_library"("text", "extensions"."vector", integer, "text"[], boolean, "uuid", "text"[]) FROM PUBLIC, "anon", "authenticated";
REVOKE ALL ON FUNCTION "public"."search_library"("text", "extensions"."vector", "text"[], integer, integer, "uuid", "text"[]) FROM PUBLIC, "anon", "authenticated";

-- Profiles arrive with their users, and follow their email and their sign-in providers.
CREATE OR REPLACE TRIGGER "on_auth_user_created"
  AFTER INSERT ON "auth"."users"
  FOR EACH ROW EXECUTE FUNCTION "public"."handle_new_user"();

CREATE OR REPLACE TRIGGER "on_auth_user_email_changed"
  AFTER UPDATE OF "email" ON "auth"."users"
  FOR EACH ROW WHEN ((("old"."email")::"text" IS DISTINCT FROM ("new"."email")::"text"))
  EXECUTE FUNCTION "public"."handle_user_email"();

CREATE OR REPLACE TRIGGER "on_auth_user_providers_changed"
  AFTER UPDATE OF "raw_app_meta_data" ON "auth"."users"
  FOR EACH ROW WHEN ((("old"."raw_app_meta_data" -> 'providers'::"text") IS DISTINCT FROM ("new"."raw_app_meta_data" -> 'providers'::"text")))
  EXECUTE FUNCTION "public"."handle_user_providers"();

-- The migration history, for drift_reader.
DO $$
BEGIN
  IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
    GRANT USAGE ON SCHEMA supabase_migrations TO drift_reader;
    GRANT SELECT ON supabase_migrations.schema_migrations TO drift_reader;
  END IF;
END
$$;

-- New objects in public start closed to the browser roles wherever the role that creates them may
-- be changed: postgres's defaults are in the dump above, supabase_admin's are set here where
-- production allows it.
DO $$
BEGIN
  ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
    REVOKE ALL ON TABLES FROM anon, authenticated;
  ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM anon, authenticated;
  ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
    REVOKE ALL ON FUNCTIONS FROM public, anon, authenticated;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'supabase_admin defaults left as they are: % may not change them', current_user;
END
$$;

-- Storage, where the Storage service runs: the Library's files (books, transcripts, PDFs and the
-- recordings it hosts), which a reader downloads once their work is published and contributors
-- add, and the public artwork the Graphics tool stores, which the service role writes.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
    RAISE NOTICE 'Storage is not running here; its buckets and policies are left out.';
    RETURN;
  END IF;

  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES
    ('library', 'library', false, 4294967296,
      ARRAY['application/pdf', 'text/plain', 'text/markdown', 'text/vtt', 'application/x-subrip',
        'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/flac',
        'video/mp4', 'video/webm', 'video/quicktime']),
    ('artwork', 'artwork', true, 10485760, ARRAY['image/webp', 'image/png', 'image/jpeg', 'image/svg+xml'])
  ON CONFLICT (id) DO UPDATE SET public = excluded.public, file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

  DROP POLICY IF EXISTS "Readers download published Library files" ON storage.objects;
  DROP POLICY IF EXISTS "Contributors add library files" ON storage.objects;
  DROP POLICY IF EXISTS "Contributors read library files" ON storage.objects;
  CREATE POLICY "Readers download published Library files" ON storage.objects
    FOR SELECT TO anon, authenticated
    USING (bucket_id = 'library' AND EXISTS (
      SELECT 1 FROM public.library_resources r
      WHERE r.storage_path = objects.name AND public.library_work_visible(r.work_id)));
  CREATE POLICY "Contributors add library files" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'library' AND (SELECT public.has_role('contributor')));
  CREATE POLICY "Contributors read library files" ON storage.objects
    FOR SELECT TO authenticated
    USING (bucket_id = 'library' AND (SELECT public.has_role('contributor')));
END
$$;
