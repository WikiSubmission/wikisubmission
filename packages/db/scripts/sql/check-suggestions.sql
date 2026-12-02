-- Fails (raises) when publishing the shelves stops being all or nothing. replace_quran_suggestions
-- is the suggest worker's one write: a batch of the wrong size, or with one card the table
-- refuses, must leave the shelves as they were, and a good batch must replace them whole. Only the
-- service role may call it. The shelves are made here, in one transaction that is rolled back,
-- since a local database has none of production's.
begin;

-- The shelves as an older publish left them, dated so that any rewrite shows.
delete from public.quran_suggestions where slot is not null;
insert into public.quran_suggestions
  (slot, section, kind, title, note, chapter_number, verse_number, appendix_number, position, generated_at)
values
  ('today', 'today', 'verse', 'Verse of the day', '', 1, 1, null, 0, timestamptz '2026-09-01 03:00:00+00'),
  ('appendix-1', 'appendices', 'appendix', 'Appendix 1', 'Check', null, null, 1, 1, timestamptz '2026-09-01 03:00:00+00');

do $$
declare
  good constant jsonb := '[
    {"slot": "today", "section": "today", "kind": "verse", "title": "Verse of the day", "note": "", "figure": null, "chapter_number": 2, "verse_number": 255, "position": 0},
    {"slot": "theme-1", "section": "themes", "kind": "search", "title": "Patience", "note": "Check", "figure": null, "query": "2:153, 3:200", "position": 1},
    {"slot": "question-1", "section": "questions", "kind": "question", "title": "Check?", "note": "Check", "figure": null, "position": 2}
  ]';
  -- The same cards, one of them a verse without its sura, which the target constraint refuses
  -- only once the old shelves are already deleted.
  broken constant jsonb := jsonb_set(good, '{0,chapter_number}', 'null');
  shelves constant jsonb := (
    select jsonb_agg(to_jsonb(s) order by s.slot) from public.quran_suggestions s
  );
  n integer;
  refused boolean;
begin
  if has_function_privilege('anon', 'public.replace_quran_suggestions(jsonb, integer)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.replace_quran_suggestions(jsonb, integer)', 'EXECUTE') then
    raise exception 'a browser role may replace the shelves';
  end if;

  -- As the worker calls it, through PostgREST with the service key.
  execute 'set local role service_role';

  -- Each refusal is held to its own message, so a batch refused for another reason, or by
  -- Postgres rather than the function, fails the check.
  refused := false;
  begin
    perform public.replace_quran_suggestions(good, 4);
  exception when raise_exception then
    refused := sqlerrm = 'a batch is exactly 4 cards, got 3';
  end;
  if not refused then raise exception 'a batch of 3 cards was not refused as 4'; end if;

  refused := false;
  begin
    perform public.replace_quran_suggestions(good -> 0, 1);
  exception when raise_exception then
    refused := sqlerrm = 'a batch is a JSON array of cards, got object';
  end;
  if not refused then raise exception 'a card that is not in a list was not refused as one'; end if;

  -- A null count once made the size guard null rather than false, and any batch was published.
  refused := false;
  begin
    perform public.replace_quran_suggestions(good, null);
  exception when raise_exception then
    refused := sqlerrm = 'a batch needs the number of cards it is expected to hold, got null';
  end;
  if not refused then raise exception 'a batch with no expected count was not refused'; end if;

  refused := false;
  begin
    perform public.replace_quran_suggestions(broken, 3);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a batch with a card the table refuses was published'; end if;

  if (select jsonb_agg(to_jsonb(s) order by s.slot) from public.quran_suggestions s) is distinct from shelves then
    raise exception 'a refused batch changed the shelves';
  end if;

  n := public.replace_quran_suggestions(good, 3);
  if n <> 3 then raise exception 'a batch of 3 cards reported %', n; end if;
  if (select array_agg(slot order by slot) from public.quran_suggestions) is distinct from
       array['question-1', 'theme-1', 'today']
     or exists (select 1 from public.quran_suggestions where generated_at <> now())
     or not exists (select 1 from public.quran_suggestions where slot = 'today' and chapter_number = 2 and verse_number = 255) then
    raise exception 'a good batch left the shelves as %',
      (select jsonb_agg(to_jsonb(s) order by s.slot) from public.quran_suggestions s);
  end if;

  execute 'reset role';
  raise notice 'the shelves are replaced whole or not at all, and by the service role alone';
end
$$;

rollback;
