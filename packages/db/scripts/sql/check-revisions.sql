-- Fails (raises) when a content table's revision stops following its edits: the offline packs are
-- versioned by it, so an edit that does not raise it never reaches a phone that holds the pack.
-- One transaction, rolled back. That a second writer to a table raises it only after the first
-- commits is the row lock the raise holds; this check runs in one session and does not test it.
begin;

do $$
declare
  a_verse text := (select verse_id from public.quran_verses order by verse_index limit 1);
  was bigint := (select revision from public.content_revisions where table_name = 'quran_verses');
  now_at bigint;
  answered record;
begin
  if a_verse is null then raise exception 'the check needs verses; run pnpm db load first'; end if;
  if was is null then raise exception 'quran_verses has no revision row'; end if;

  -- Two statements in one transaction raise it once, and a paused change log raises it all the same.
  perform set_config('ws.audit', 'off', true);
  update public.quran_verses set english = english || ' (check)' where verse_id = a_verse;
  update public.quran_verses set english = english || ' (check)' where verse_id = a_verse;
  perform set_config('ws.audit', '', true);
  now_at := (select revision from public.content_revisions where table_name = 'quran_verses');
  if now_at <> was + 1 then
    raise exception 'quran_verses went from revision % to % in one transaction, not by one', was, now_at;
  end if;

  -- What the packs ask, through the public key: the revision, and none for a table never named.
  perform set_config('role', 'anon', true);
  select * into answered from public.content_revisions(array['quran_verses', 'no_such_table'])
  where table_name = 'quran_verses';
  if answered.revision <> now_at then
    raise exception 'content_revisions answered % for quran_verses, not %', answered.revision, now_at;
  end if;
  if (select revision from public.content_revisions(array['no_such_table'])) <> 0 then
    raise exception 'content_revisions answered a revision for a table it does not hold';
  end if;
  perform set_config('role', 'postgres', true);

  -- A role in the browser can neither read the counters nor raise them by hand.
  if has_table_privilege('anon', 'public.content_revisions', 'select')
    or has_table_privilege('authenticated', 'public.content_revisions', 'update') then
    raise exception 'a browser role can reach content_revisions';
  end if;
end
$$;

rollback;
