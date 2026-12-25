-- Fails (raises) when a role can do more than the migrations mean it to. The browser's roles
-- (anon, authenticated) may not write, truncate or alter any public table, and authenticated
-- updates exactly the columns listed below; every public table has row security and every view
-- reads as its viewer; the security definer functions they may call are the ones listed; the
-- library search is the ai service's alone; a table a future migration creates starts closed;
-- every Storage policy names a bucket that exists and asks a role of a signed-in person; and
-- drift_reader, whose URL sits in CI, reads the content tables and the migration history alone.
--
-- Run with content_tables set (psql -v content_tables="$CONTENT_TABLES"), the tables the change
-- log watches must be exactly that list; with blanked_columns (BLANKED_COLUMNS), drift_reader reads
-- every column of them but those.
\if :{?content_tables}
select set_config('ws.check_content_tables', :'content_tables', false) \gset
\endif
\if :{?blanked_columns}
select set_config('ws.check_blanked_columns', :'blanked_columns', false) \gset
\endif

do $$
declare
  r record;
  bad text := '';
  -- table.column, for each column authenticated may update; the policies decide whose rows.
  column_updates text[] := array[
    'ai_sources.enabled',
    'ai_documents.enabled',
    'graphics_prompts.body',
    'ai_prompts.body'
  ];
  -- Security definer functions the browser's roles may execute. A trigger function cannot be
  -- called directly, so those are left out.
  definers text[] := array['public.quran_reciter_suras', 'public.studio_recited', 'public.studio_recitation', 'public.studio_album_linked', 'public.offer_quran_reciter', 'public.set_default_quran_reciter', 'public.order_quran_reciters', 'public.set_quran_reciter_picture', 'public.request_quran_reciter_picture', 'public.remove_quran_reciter_picture', 'public.publish_quran_edition', 'public.remove_quran_edition', 'public.start_quran_reciter_sura', 'public.finish_quran_reciter_sura', 'public.take_quran_reciter_down', 'public.withdraw_quran_reciter', 'public.remove_quran_reciter', 'public.start_studio_asset', 'public.finish_studio_asset', 'public.show_studio_asset', 'public.save_studio_asset', 'public.start_studio_album', 'public.save_studio_album', 'public.describe_studio_album', 'public.stand_studio_album', 'public.sort_studio_album', 'public.order_studio_shelves', 'public.feature_in_studio', 'public.order_studio_featured', 'public.studio_keeps', 'public.studio_edits', 'public.studio_invited', 'public.studio_invitees', 'public.set_studio_invite', 'public.collaborators_of', 'public.public_collaborators', 'public.add_collaborators', 'public.remove_collaborator', 'public.account_of', 'public.keeps_collaborators', 'public.shows_collaborators', 'public.set_studio_access', 'public.studio_collections', 'public.remove_studio_album', 'public.remove_studio_asset', 'public.count_app_action', 'public.app_action_days', 'public.count_app_open', 'public.app_activity', 'public.app_history_activity', 'public.whats_new_for', 'public.save_whats_new_edition', 'public.set_whats_new_published', 'public.remove_whats_new_edition', 'public.save_whats_new_feature', 'public.remove_whats_new_feature', 'public.order_whats_new_features', 'public.member_ai_usage', 'public.member_snapshot', 'public.member_directory', 'public.ai_usage_days', 'public.member_join_days', 'public.ai_usage_accounts', 'public.member_notification_preferences', 'public.library_work_visible', 'public.library_sources_visible', 'public.save_library_work', 'public.set_library_publication', 'public.set_library_ai_preface', 'public.request_library_hosting', 'public.remove_library_work', 'public.save_library_part', 'public.remove_library_part', 'public.replace_library_text', 'public.add_library_resource', 'public.remove_library_resource', 'public.replace_library_resource', 'public.library_file_moved', 'public.save_library_shelf', 'public.reorder_library_shelves', 'public.reorder_library_works', 'public.ai_library_makeup', 'public.ai_library_shelves', 'public.set_library_shelf_ai', 'public.remove_library_shelf', 'public.save_library_topic', 'public.set_library_topic', 'public.remove_library_topic', 'public.save_library_author', 'public.set_library_author', 'public.set_library_author_role', 'public.remove_library_author', 'public.ai_flat', 'public.library_topic_counts', 'public.library_topic', 'public.library_topic_lines', 'public.ai_quote_found', 'public.save_ai_position', 'public.set_ai_position_topic', 'public.add_ai_evidence', 'public.remove_ai_evidence', 'public.set_ai_position_state', 'public.remove_ai_position', 'public.save_ai_topic_entry', 'public.set_ai_topic_entry_state', 'public.save_ai_limits', 'public.add_ai_prompt', 'public.reset_ai_allowances', 'public.has_role', 'public.viewer_role', 'public.set_preference', 'public.delete_account', 'public.content_versions', 'public.content_revisions', 'public.set_member', 'public.save_community', 'public.revert_community_edit', 'public.remove_community', 'public.save_meetup', 'public.remove_meetup', 'public.reorder_community_meetups', 'public.save_contact', 'public.remove_contact', 'public.link_contact', 'public.set_community_vicinity', 'public.save_vicinity', 'public.change_community_id', 'public.set_community_aliases', 'public.reorder_community_contacts', 'public.unlink_contact', 'public.save_location', 'public.link_location', 'public.unlink_location', 'public.remove_location', 'public.save_online_community', 'public.set_community_disclaimer', 'public.remove_online_community', 'public.reorder_online_communities', 'public.reorder_communities', 'public.save_online_contact', 'public.link_online_contact', 'public.unlink_online_contact', 'public.community_history', 'public.set_religion', 'public.remove_religion', 'public.set_practice_place', 'public.remove_practice_place', 'public.set_bookmark', 'public.import_bookmark', 'public.remove_bookmark', 'public.record_reading', 'public.record_search', 'public.record_history_batch', 'public.forget_history', 'public.forget_history_entry', 'public.register_notification_device', 'public.set_notification_device', 'public.remove_notification_device', 'public.send_test_notification', 'public.save_notification_template', 'public.admin_set_notification_device', 'public.admin_remove_notification_device', 'public.save_quran_day', 'public.save_quran_text', 'public.quran_language_progress', 'public.quran_language_next', 'public.quran_language_mine', 'public.quran_reciter_files', 'public.quran_recorded', 'public.save_quran_reciter', 'public.save_music_artist', 'public.save_music_genre', 'public.remove_music_genre', 'public.remove_music_artist', 'public.save_music_track', 'public.remove_music_track', 'public.set_music_favorite', 'public.reorder_music', 'public.save_music_sound', 'public.remove_music_sound', 'public.start_music_track', 'public.save_music_piece', 'public.request_music_job', 'public.request_music_sound', 'public.request_music_sample', 'public.add_music_sample', 'public.judge_music_sample', 'public.cancel_music_jobs', 'public.let_go_music_take', 'public.remove_music_cover', 'public.make_music_live', 'public.music_studio_state', 'public.save_music_studio', 'public.ai_conversation_messages', 'public.remove_ai_conversations', 'public.import_ai_conversation', 'public.share_ai_conversation', 'public.rename_ai_conversation', 'public.unshare_ai_conversation', 'public.ai_shared_conversation', 'public.publish_notification_announcement', 'public.withdraw_notification_announcement', 'public.unsubscribe_email', 'public.email_choices', 'public.set_email_choice', 'public.announcement_reach', 'public.announcement_people', 'public.announcement_app_versions', 'public.notices_for', 'public.job_health', 'public.apns_addresses_known', 'public.save_notice', 'public.set_notice_published', 'public.remove_notice', 'public.team', 'public.set_avatar', 'public.clear_avatar', 'public.can_contribute', 'public.request_contribution', 'public.decide_contribution_request', 'public.grant_contribution', 'public.revoke_contribution', 'public.withdraw_contribution_request', 'public.leave_contribution', 'public.contribution_access', 'public.contribution_request_list', 'public.contribution_history', 'public.kept_communities', 'public.submit_suggestion', 'public.decide_suggestion', 'public.suggestion_list', 'public.set_prayer', 'public.prayer_days', 'public.writer_overview', 'public.request_writer_job', 'public.cancel_writer_job', 'public.save_writer_settings', 'public.document_signers', 'public.sign_document', 'public.clear_document_signatures'];
  listed text[] := nullif(
    string_to_array(btrim(regexp_replace(coalesce(current_setting('ws.check_content_tables', true), ''), '\s+', ' ', 'g')), ' '),
    '{}'
  );
  audited text[];
  blanked text[] := coalesce(nullif(
    string_to_array(btrim(regexp_replace(coalesce(current_setting('ws.check_blanked_columns', true), ''), '\s+', ' ', 'g')), ' '),
    '{}'), array['contacts.email', 'contacts.phone']);
begin
  for r in
    select c.oid, c.relname, c.relkind, c.relrowsecurity, c.reloptions
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  loop
    if has_table_privilege('anon', r.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
       or has_table_privilege('authenticated', r.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') then
      bad := bad || format(' %s is writable by a browser role;', r.relname);
    end if;
    if has_any_column_privilege('anon', r.oid, 'INSERT, UPDATE')
       or has_any_column_privilege('authenticated', r.oid, 'INSERT') then
      bad := bad || format(' %s has a column a browser role may insert or anon may update;', r.relname);
    end if;
    if r.relkind in ('r', 'p') and not r.relrowsecurity then
      bad := bad || format(' %s has no row security;', r.relname);
    end if;
    if r.relkind = 'v'
       and (has_table_privilege('anon', r.oid, 'SELECT') or has_table_privilege('authenticated', r.oid, 'SELECT'))
       and not coalesce('security_invoker=true' = any(r.reloptions), false) then
      bad := bad || format(' the view %s reads as its owner, past row security;', r.relname);
    end if;
  end loop;

  for r in
    select c.relname || '.' || a.attname as col
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped
      and has_column_privilege('authenticated', c.oid, a.attnum, 'UPDATE')
      and not (c.relname || '.' || a.attname = any(column_updates))
  loop
    bad := bad || format(' authenticated may update %s;', r.col);
  end loop;

  if exists (select 1 from pg_namespace where nspname = 'internal') then
    bad := bad || ' the internal schema still exists;';
  end if;

  if has_function_privilege('anon', 'public.search_ai_library(text, extensions.vector, integer, text[], boolean, uuid, text[])', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.search_ai_library(text, extensions.vector, integer, text[], boolean, uuid, text[])', 'EXECUTE') then
    bad := bad || ' search_ai_library is executable by a browser role;';
  end if;

  if has_function_privilege('anon', 'public.search_library(text, extensions.vector, text[], integer, integer, uuid, text[], boolean)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.search_library(text, extensions.vector, text[], integer, integer, uuid, text[], boolean)', 'EXECUTE') then
    bad := bad || ' search_library is executable by a browser role;';
  end if;

  -- Execute for everyone is how a function is born; each one the browser may call is granted by name.
  for r in
    select p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where n.nspname = 'public' and a.grantee = 0
  loop
    bad := bad || format(' %s is executable by everyone;', r.proname);
  end loop;

  -- In any schema, so an extension a stack upgrade adds is caught too (pg_net's HTTP calls were).
  for r in
    select n.nspname || '.' || p.proname as fn
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where p.prosecdef
      and n.nspname not in ('pg_catalog', 'information_schema')
      and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
      and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE'))
      and not (n.nspname || '.' || p.proname = any(definers))
      -- The local stack's image installs pg_graphql as supabase_admin, which a migration there
      -- cannot drop; PostgREST serves public alone (config.toml), and production has no pg_graphql.
      and not (n.nspname = 'graphql' and exists (select 1 from pg_extension where extname = 'pg_graphql'))
  loop
    bad := bad || format(' the security definer %s is executable by a browser role;', r.fn);
  end loop;

  if exists (
    select 1
    from pg_default_acl d
    join pg_namespace n on n.oid = d.defaclnamespace
    join pg_roles o on o.oid = d.defaclrole
    cross join lateral aclexplode(d.defaclacl) a
    join pg_roles g on g.oid = a.grantee
    where n.nspname = 'public'
      and o.oid = (select relowner from pg_class where oid = 'public.quran_verses'::regclass)
      and g.rolname in ('anon', 'authenticated')
  ) then
    bad := bad || ' the tables'' owner still grants browser roles by default in public;';
  end if;

  -- The change log's tables: each keyed (the log names a row by its key), each refusing a
  -- truncate, each readable by drift_reader for the sync.
  select array_agg(c.relname::text order by c.relname) into audited
  from pg_trigger tr
  join pg_class c on c.oid = tr.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
  where tr.tgfoid = 'public.record_content_change()'::regprocedure and n.nspname = 'public';
  if listed is not null then
    for r in select t from unnest(listed) t except select t from unnest(audited) t loop
      bad := bad || format(' %s is in CONTENT_TABLES without the change log''s trigger;', r.t);
    end loop;
    for r in select t from unnest(audited) t except select t from unnest(listed) t loop
      bad := bad || format(' %s has the change log''s trigger but is not in CONTENT_TABLES;', r.t);
    end loop;
  end if;
  for r in select t from unnest(audited) t loop
    if not exists (select 1 from pg_index i where i.indrelid = format('public.%I', r.t)::regclass and i.indisprimary) then
      bad := bad || format(' the content table %s has no primary key;', r.t);
    end if;
    if not exists (
      select 1 from pg_trigger tr
      where tr.tgrelid = format('public.%I', r.t)::regclass
        and tr.tgfoid = to_regprocedure('public.refuse_content_truncate()')
    ) then
      bad := bad || format(' the content table %s may be truncated;', r.t);
    end if;
    if not exists (
      select 1 from pg_trigger tr
      where tr.tgrelid = format('public.%I', r.t)::regclass
        and tr.tgfoid = to_regprocedure('public.raise_content_revision()')
    ) then
      bad := bad || format(' the content table %s does not raise its revision, so a pack would not see its edits;', r.t);
    end if;
  end loop;

  -- guest_registrar, the site's key for a guest's notification device, registers one and does
  -- nothing else: no other definer, no table, no role behind it.
  if exists (select 1 from pg_roles where rolname = 'guest_registrar') then
    for r in
      select g.rolname from pg_auth_members m join pg_roles g on g.oid = m.roleid
      where m.member = 'guest_registrar'::regrole
    loop
      bad := bad || format(' guest_registrar is a member of %s;', r.rolname);
    end loop;
    for r in
      select p.oid::regprocedure::text as fn from pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.prosecdef
        and p.proname <> 'register_notification_device'
        and has_function_privilege('guest_registrar', p.oid, 'EXECUTE')
    loop
      bad := bad || format(' guest_registrar may execute the security definer %s;', r.fn);
    end loop;
    for r in
      select c.relname as t from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p')
        and has_table_privilege('guest_registrar', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
    loop
      bad := bad || format(' guest_registrar may read or write %s;', r.t);
    end loop;
  else
    bad := bad || ' there is no guest_registrar role;';
  end if;

  -- A role it belongs to (pg_read_all_data was one) would read for it, so it belongs to none.
  if exists (select 1 from pg_roles where rolname = 'drift_reader') then
    for r in
      select g.rolname from pg_auth_members m join pg_roles g on g.oid = m.roleid
      where m.member = 'drift_reader'::regrole
    loop
      bad := bad || format(' drift_reader is a member of %s;', r.rolname);
    end loop;
    for r in
      select n.nspname || '.' || c.relname as rel
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(c.relacl) a
      where a.grantee = 'drift_reader'::regrole
        and not (n.nspname = 'public' and c.relname = any(audited) and a.privilege_type = 'SELECT')
        and not (n.nspname = 'supabase_migrations' and c.relname = 'schema_migrations' and a.privilege_type = 'SELECT')
    loop
      bad := bad || format(' drift_reader holds a grant on %s, which is not content;', r.rel);
    end loop;
    for r in
      select n.nspname || '.' || c.relname || '.' || at.attname as col
      from pg_attribute at
      join pg_class c on c.oid = at.attrelid
      join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(at.attacl) a
      where a.grantee = 'drift_reader'::regrole
        and not (n.nspname = 'public' and c.relname = any(audited) and a.privilege_type = 'SELECT')
    loop
      bad := bad || format(' drift_reader holds a grant on %s, which is not content;', r.col);
    end loop;
    -- Every column of the content tables, but the ones pnpm db sync blanks (BLANKED_COLUMNS in
    -- lib.sh), which it may not read at all: how to reach real people stays out of CI.
    for r in
      select c.relname || '.' || at.attname as col,
        c.relname || '.' || at.attname = any(blanked) as blank,
        has_column_privilege('drift_reader', c.oid, at.attnum, 'SELECT') as readable
      from pg_attribute at
      join pg_class c on c.oid = at.attrelid
      where c.relnamespace = 'public'::regnamespace and c.relname = any(audited)
        and at.attnum > 0 and not at.attisdropped
    loop
      if r.blank and r.readable then
        bad := bad || format(' drift_reader reads %s, which pnpm db sync blanks;', r.col);
      elsif not r.blank and not r.readable then
        bad := bad || format(' drift_reader cannot read %s, so pnpm db sync fails;', r.col);
      end if;
    end loop;
  end if;

  -- Where Storage runs, the dashboard's library uploads need their four policies and a person's
  -- own pictures their four, and every policy must name a bucket that exists (a dropped bucket
  -- takes its policies with it) and ask a signed-in person's role, or, for the avatars bucket,
  -- that the file is in the person's own folder. Two are for every reader and ask what names
  -- the file instead: a Library work the reader may see, or an edition of the Quran. Pictures in
  -- the public artwork bucket are written by the ai service with the service role, which needs
  -- none.
  if to_regclass('storage.objects') is not null then
    for r in
      select p.name from unnest(array[
        'Contributors read library files', 'Contributors add library files', 'Readers download published Library files',
        'Readers download the Quran''s editions', 'Guests read live Studio files', 'Guests read linked Studio files',
        'Members read their own avatars', 'Members add their own avatars',
        'Members replace their own avatars', 'Members remove their own avatars'
      ]) as p(name)
      where not exists (
        select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = p.name
      )
    loop
      bad := bad || format(' storage policy "%s" is missing;', r.name);
    end loop;
    for r in
      select p.policyname, p.roles, coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '') as rule
      from pg_policies p
      where p.schemaname = 'storage' and p.tablename = 'objects'
    loop
      if r.roles <> array['authenticated']::name[] and not (
        r.policyname in ('Readers download published Library files', 'Readers download the Quran''s editions')
        and r.roles = array['anon','authenticated']::name[]
      ) and not (r.policyname in ('Guests read live Studio files', 'Guests read linked Studio files')
        and r.roles = array['anon']::name[]) then
        bad := bad || format(' storage policy "%s" applies to %s, not authenticated alone;', r.policyname, r.roles);
      end if;
      if r.rule !~ '(has_role|can_contribute)\(' and not (
        r.policyname = 'Readers download published Library files' and r.rule ~ 'library_work_visible\('
      ) and not (
        r.policyname = 'Readers download the Quran''s editions' and r.rule ~ 'quran_editions e'
      ) and not (
        r.policyname = 'Guests read live Studio files' and r.rule ~ 'studio_assets a' and r.rule ~ 'state = ''review'''
      ) and not (
        r.policyname = 'Guests read linked Studio files' and r.rule ~ 'studio_assets a' and r.rule ~ 'state = ''draft'''
      ) and not (
        r.rule ~ 'bucket_id = ''avatars''::text' and r.rule ~ 'foldername\(name\)\)\[1\] = \(\( SELECT auth\.uid\(\) AS uid\)\)::text'
      ) then
        bad := bad || format(' storage policy "%s" asks no role;', r.policyname);
      end if;
      if not exists (
        select 1 from storage.buckets b where strpos(r.rule, format('bucket_id = %L::text', b.id)) > 0
      ) then
        bad := bad || format(' storage policy "%s" names no bucket that exists;', r.policyname);
      end if;
    end loop;
  end if;

  if bad <> '' then
    raise exception 'privileges do not hold:%', bad;
  end if;
  raise notice 'browser roles can only read what they are granted, and drift_reader reads content alone';
end
$$;
