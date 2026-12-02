-- Three groups shows its groups' names from the start, and a day's study reads as prose.
--
-- Guessing what joined three tiles was a riddle more than a test of what the Quran says; with the
-- names in view ("In Joseph's dream", "When the caravan came"), the player sorts by what they
-- know. A day's study was an overview with lists (what to notice, people and places); it becomes a
-- few paragraphs to read, with the verses it leans on set apart as quotes. No study was written in
-- production before this, so the narrower check is added again without meeting one.

/**
 * A round as a player sees it after `p_moves`, the moves made so far, in order:
 *
 *   { id, kind, done, points (once done), max: 3, ...what the game shows, reveal }
 *
 * `reveal` is null until the round is over, then the answer, `explanation` and `evidence`. Each
 * game's moves, what it shows, and how it scores:
 *
 * - word, fact, said: `{choice}`, one. Shows `choices` and `chosen`, with `prompt` (and
 *   `verse_key` for a word) or `quote`. Right is three. Reveals `answer`, and a line's `verse_key`.
 * - order: `{order}`, the four shown places in the order the player puts them, three tries. Shows
 *   `items` and `tries` (`{order, places}`, which places were right) and `left`. Right on the first
 *   try is three, the second two, the third one. Reveals `order`, the shown places in their right
 *   order, and `keys`, the verses in order.
 * - whoami: `{guess}`, one of the eight `choices`, or `{clue: true}` for the next clue. One clue
 *   shows at first; a wrong guess shows the next too, and a third wrong guess ends the round. Shows
 *   `clues` (their text), `choices`, `guesses`, `left` (wrong guesses left) and `more` (a clue still
 *   hidden). Right with one or two clues shown is three, with three two, with more one. Reveals
 *   `answer` and every clue with its `verse_key`.
 * - groups: `{items}`, three of the nine shown, none of a group found. Shows `labels` (the three
 *   groups' names, from the start, so the player sorts by what they know), `items`, `found`
 *   (`{group, label, items}` in the order found; the last group falls into place on its own),
 *   `tries` (`{items, away}`, each wrong one, `away` when two of the three belonged together),
 *   `mistakes` and `left` (mistakes left, of three). Solved with no mistake is three, one is two,
 *   two is one; three mistakes end it at none. Reveals `groups`, `{label, items}` each.
 *
 * Refuses a malformed move, a move once the round is over, and a guess or a try repeated.
 */
create or replace function public.challenge_view(r public.challenge_rounds, p_moves jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  b jsonb := r.body;
  moves jsonb := coalesce(p_moves, '[]'::jsonb);
  m jsonb;
  total integer;
  i integer;
  j integer;
  done boolean := false;
  points integer := 0;
  shows jsonb;
  reveal jsonb;
  chosen integer;
  perm integer[];
  inverse integer[];
  picked integer[];
  places boolean[];
  tries jsonb := '[]'::jsonb;
  shown_clues integer := 1;
  wrong integer := 0;
  guesses integer[] := '{}';
  found integer[] := '{}';
  groups_of integer[];
  g integer;
  mistakes integer := 0;
begin
  if jsonb_typeof(moves) <> 'array' then
    raise exception 'moves are a list' using errcode = '22023';
  end if;
  total := jsonb_array_length(moves);

  case r.kind
  when 'word', 'fact', 'said' then
    if total > 1 then raise exception 'the round is over' using errcode = '22023'; end if;
    if total = 1 then
      chosen := public.challenge_move_index(moves->0->'choice', 0, 3);
      done := true;
      points := case when chosen = (b->>'answer')::integer then 3 else 0 end;
    end if;
    shows := jsonb_build_object('choices', b->'choices', 'chosen', chosen)
      || case r.kind
        when 'word' then jsonb_build_object('prompt', b->'prompt', 'verse_key', b->'verse_key')
        when 'fact' then jsonb_build_object('prompt', b->'prompt')
        else jsonb_build_object('quote', b->'quote') end;
    reveal := jsonb_build_object('answer', b->'answer')
      || case when r.kind = 'said' then jsonb_build_object('verse_key', b->'verse_key') else '{}'::jsonb end;

  when 'order' then
    perm := public.challenge_shuffle(r.id::text, 4);
    for i in 0 .. total - 1 loop
      if done then raise exception 'the round is over' using errcode = '22023'; end if;
      picked := public.challenge_move_indexes(moves->i->'order', 4, 0, 3, false);
      select array_agg(perm[picked[p + 1] + 1] = p order by p) into places from generate_series(0, 3) p;
      tries := tries || jsonb_build_array(jsonb_build_object('order', to_jsonb(picked), 'places', to_jsonb(places)));
      if false <> all (places) then done := true; points := 3 - i;
      elsif i = 2 then done := true; points := 0;
      end if;
    end loop;
    select array_agg(s order by perm[s + 1]) into inverse from generate_series(0, 3) s;
    shows := jsonb_build_object(
      'items', (select jsonb_agg(b->'verses'->perm[s + 1]->'text' order by s) from generate_series(0, 3) s),
      'tries', tries, 'left', 3 - total);
    reveal := jsonb_build_object('order', to_jsonb(inverse),
      'keys', (select jsonb_agg(v->'key' order by o) from jsonb_array_elements(b->'verses') with ordinality as t(v, o)));

  when 'whoami' then
    for i in 0 .. total - 1 loop
      if done then raise exception 'the round is over' using errcode = '22023'; end if;
      m := moves->i;
      if jsonb_typeof(m) = 'object' and m->'clue' = 'true'::jsonb then
        if shown_clues >= 5 then raise exception 'no clue left' using errcode = '22023'; end if;
        shown_clues := shown_clues + 1;
      else
        chosen := public.challenge_move_index(m->'guess', 0, 7);
        if chosen = any (guesses) then raise exception 'guessed already' using errcode = '22023'; end if;
        guesses := guesses || chosen;
        if chosen = (b->>'answer')::integer then
          done := true;
          points := case when shown_clues <= 2 then 3 when shown_clues = 3 then 2 else 1 end;
        else
          wrong := wrong + 1;
          if wrong >= 3 then done := true; points := 0;
          else shown_clues := least(shown_clues + 1, 5);
          end if;
        end if;
      end if;
    end loop;
    shows := jsonb_build_object(
      'clues', (select jsonb_agg(c->'text' order by o) from jsonb_array_elements(b->'clues') with ordinality as t(c, o)
        where o <= shown_clues),
      'choices', b->'choices', 'guesses', to_jsonb(guesses), 'left', 3 - wrong, 'more', shown_clues < 5);
    reveal := jsonb_build_object('answer', b->'answer', 'clues', b->'clues');

  when 'groups' then
    perm := public.challenge_shuffle(r.id::text, 9);
    -- The shown place of each item, kept in group order: the item at k (from 0) shows at inverse[k + 1].
    select array_agg(s order by perm[s + 1]) into inverse from generate_series(0, 8) s;
    for i in 0 .. total - 1 loop
      if done then raise exception 'the round is over' using errcode = '22023'; end if;
      picked := public.challenge_move_indexes(moves->i->'items', 3, 0, 8, true);
      select array_agg(perm[x + 1] / 3) into groups_of from unnest(picked) x;
      if exists (select 1 from unnest(groups_of) x where x = any (found)) then
        raise exception 'a group found already' using errcode = '22023';
      end if;
      if exists (select 1 from jsonb_array_elements(tries) t where t->'items' = to_jsonb(picked)) then
        raise exception 'tried already' using errcode = '22023';
      end if;
      select max(c) into j from (select count(*) as c from unnest(groups_of) x group by x) counts;
      if j = 3 then
        found := found || groups_of[1];
        if cardinality(found) = 2 then
          select g2 into g from generate_series(0, 2) g2 where not (g2 = any (found));
          found := found || g;
          done := true;
          points := case when mistakes = 0 then 3 when mistakes = 1 then 2 else 1 end;
        end if;
      else
        mistakes := mistakes + 1;
        tries := tries || jsonb_build_array(jsonb_build_object('items', to_jsonb(picked), 'away', j = 2));
        if mistakes >= 3 then done := true; points := 0; end if;
      end if;
    end loop;
    shows := jsonb_build_object(
      'items', (select jsonb_agg(b->'groups'->(perm[s + 1] / 3)->'items'->(perm[s + 1] % 3) order by s)
        from generate_series(0, 8) s),
      'found', coalesce((select jsonb_agg(jsonb_build_object(
          'group', f, 'label', b->'groups'->f->'label',
          'items', (select jsonb_agg(inverse[f * 3 + k + 1] order by k) from generate_series(0, 2) k))
        order by o) from unnest(found) with ordinality as t(f, o)), '[]'::jsonb),
      'labels', (select jsonb_agg(b->'groups'->gi->'label' order by gi) from generate_series(0, 2) gi),
      'tries', tries, 'mistakes', mistakes, 'left', 3 - mistakes);
    reveal := jsonb_build_object('groups', (select jsonb_agg(jsonb_build_object(
        'label', b->'groups'->f->'label',
        'items', (select jsonb_agg(inverse[f * 3 + k + 1] order by k) from generate_series(0, 2) k))
      order by f) from generate_series(0, 2) f));
  end case;

  return jsonb_build_object('id', r.id, 'kind', r.kind, 'done', done,
      'points', case when done then points end, 'max', 3)
    || shows
    || jsonb_build_object('reveal', case when done then reveal
      || jsonb_build_object('explanation', r.explanation, 'evidence', to_jsonb(r.evidence)) end);
end $$;

/** Whether a day's study is a few paragraphs to read, with up to three verses quoted. */
create or replace function public.day_study_ok(s jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  e jsonb;
begin
  if s is null or jsonb_typeof(s) <> 'object' then return false; end if;
  if jsonb_typeof(s->'paragraphs') <> 'array' or jsonb_array_length(s->'paragraphs') not between 2 and 6 then return false; end if;
  if exists (select 1 from jsonb_array_elements(s->'paragraphs') x
    where jsonb_typeof(x) <> 'string' or length(btrim(x #>> '{}')) not between 40 and 900) then
    return false;
  end if;
  if jsonb_typeof(s->'quotes') <> 'array' or jsonb_array_length(s->'quotes') > 3 then return false; end if;
  for e in select x from jsonb_array_elements(s->'quotes') x loop
    if not public.challenge_key_ok(e->'key') or jsonb_typeof(e->'text') <> 'string'
      or length(btrim(e->>'text')) not between 1 and 600
      or (e ? 'after' and not public.challenge_index_ok(e->'after', 0, 5)) then
      return false;
    end if;
  end loop;
  return true;
end $$;

alter table public.quran_days drop constraint quran_days_study_check;
alter table public.quran_days add constraint quran_days_study_check check (study is null or public.day_study_ok(study));
comment on column public.quran_days.study is 'What the Study view shows: paragraphs (two to six, prose) and quotes ({key, text, after}: up to three verses, each set after the paragraph at index after, else at the end).';
