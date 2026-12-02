-- Shared root is no longer a challenge game. Its rounds are content and leave production by
-- pnpm db prod:run before this runs; the narrower kind check refuses any left. A day's third
-- place is now always a passage to put in order.

alter table public.challenge_rounds drop constraint challenge_rounds_kind_check;
alter table public.challenge_rounds
  add constraint challenge_rounds_kind_check check (kind in ('word', 'fact', 'said', 'order', 'whoami', 'groups'));
comment on column public.challenge_rounds.kind is 'word: the word missing from a verse. fact: a question on what God says. said: who says a quoted line. order: four verses put back in order. whoami: a person or place guessed from clues. groups: sixteen tiles sorted into four groups.';

/**
 * Whether a round's body holds what its game needs, so the rules never meet a malformed one.
 *
 * - word: `verse_key`, `prompt` (the verse with "_____" for the word), `choices` (four words),
 *   `answer` (0 to 3).
 * - fact: `prompt`, `choices` (four), `answer`.
 * - said: `quote` (the line), `verse_key` (where it is said), `choices` (four speakers), `answer`.
 * - order: `verses`, four `{key, text}` in their right order.
 * - whoami: `clues`, five `{text, verse_key}`, hardest first; `choices`, eight names; `answer`.
 * - groups: `groups`, four `{label, items}` of four items each, sixteen different items in all.
 */
create or replace function public.challenge_body_ok(p_kind text, b jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  e jsonb;
begin
  if b is null or jsonb_typeof(b) <> 'object' then return false; end if;
  case p_kind
  when 'word', 'fact', 'said' then
    if not public.challenge_strings(b->'choices', 4, 160) or not public.challenge_index_ok(b->'answer', 0, 3) then
      return false;
    end if;
    if p_kind = 'said' then
      return public.challenge_key_ok(b->'verse_key') and jsonb_typeof(b->'quote') = 'string'
        and length(btrim(b->>'quote')) between 1 and 900;
    end if;
    if jsonb_typeof(b->'prompt') <> 'string' or length(btrim(b->>'prompt')) not between 1 and 1200 then
      return false;
    end if;
    return p_kind = 'fact' or (public.challenge_key_ok(b->'verse_key') and strpos(b->>'prompt', '_____') > 0);
  when 'order' then
    if jsonb_typeof(b->'verses') <> 'array' or jsonb_array_length(b->'verses') <> 4 then return false; end if;
    for e in select x from jsonb_array_elements(b->'verses') x loop
      if not public.challenge_key_ok(e->'key') or jsonb_typeof(e->'text') <> 'string'
        or length(btrim(e->>'text')) not between 1 and 900 then
        return false;
      end if;
    end loop;
    return (select count(distinct lower(btrim(x->>'text'))) from jsonb_array_elements(b->'verses') x) = 4;
  when 'whoami' then
    if jsonb_typeof(b->'clues') <> 'array' or jsonb_array_length(b->'clues') <> 5
      or not public.challenge_strings(b->'choices', 8, 60) or not public.challenge_index_ok(b->'answer', 0, 7) then
      return false;
    end if;
    for e in select x from jsonb_array_elements(b->'clues') x loop
      if jsonb_typeof(e->'text') <> 'string' or length(btrim(e->>'text')) not between 1 and 400
        or not public.challenge_key_ok(e->'verse_key') then
        return false;
      end if;
    end loop;
    return true;
  when 'groups' then
    if jsonb_typeof(b->'groups') <> 'array' or jsonb_array_length(b->'groups') <> 4 then return false; end if;
    for e in select x from jsonb_array_elements(b->'groups') x loop
      if jsonb_typeof(e->'label') <> 'string' or length(btrim(e->>'label')) not between 1 and 120
        or not public.challenge_strings(e->'items', 4, 40) then
        return false;
      end if;
    end loop;
    return (select count(distinct lower(btrim(i #>> '{}')))
      from jsonb_array_elements(b->'groups') g, jsonb_array_elements(g->'items') i) = 16;
  else
    return false;
  end case;
end $$;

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
 * - groups: `{items}`, four of the sixteen shown, none of a group found. Shows `items`, `found`
 *   (`{group, label, items}` in the order found; the last group falls into place on its own),
 *   `tries` (`{items, away}`, each wrong one, `away` when three of the four belonged together),
 *   `mistakes` and `left` (mistakes left, of four). Solved with none or one mistake is three, two
 *   is two, three is one; four mistakes end it at none. Reveals `groups`, `{label, items}` each.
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
    perm := public.challenge_shuffle(r.id::text, 16);
    -- The shown place of each item, kept in group order: the item at k (from 0) shows at inverse[k + 1].
    select array_agg(s order by perm[s + 1]) into inverse from generate_series(0, 15) s;
    for i in 0 .. total - 1 loop
      if done then raise exception 'the round is over' using errcode = '22023'; end if;
      picked := public.challenge_move_indexes(moves->i->'items', 4, 0, 15, true);
      select array_agg(perm[x + 1] / 4) into groups_of from unnest(picked) x;
      if exists (select 1 from unnest(groups_of) x where x = any (found)) then
        raise exception 'a group found already' using errcode = '22023';
      end if;
      if exists (select 1 from jsonb_array_elements(tries) t where t->'items' = to_jsonb(picked)) then
        raise exception 'tried already' using errcode = '22023';
      end if;
      select max(c) into j from (select count(*) as c from unnest(groups_of) x group by x) counts;
      if j = 4 then
        found := found || groups_of[1];
        if cardinality(found) = 3 then
          select g2 into g from generate_series(0, 3) g2 where not (g2 = any (found));
          found := found || g;
          done := true;
          points := case when mistakes <= 1 then 3 when mistakes = 2 then 2 else 1 end;
        end if;
      else
        mistakes := mistakes + 1;
        tries := tries || jsonb_build_array(jsonb_build_object('items', to_jsonb(picked), 'away', j = 3));
        if mistakes >= 4 then done := true; points := 0; end if;
      end if;
    end loop;
    shows := jsonb_build_object(
      'items', (select jsonb_agg(b->'groups'->(perm[s + 1] / 4)->'items'->(perm[s + 1] % 4) order by s)
        from generate_series(0, 15) s),
      'found', coalesce((select jsonb_agg(jsonb_build_object(
          'group', f, 'label', b->'groups'->f->'label',
          'items', (select jsonb_agg(inverse[f * 4 + k + 1] order by k) from generate_series(0, 3) k))
        order by o) from unnest(found) with ordinality as t(f, o)), '[]'::jsonb),
      'tries', tries, 'mistakes', mistakes, 'left', 4 - mistakes);
    reveal := jsonb_build_object('groups', (select jsonb_agg(jsonb_build_object(
        'label', b->'groups'->f->'label',
        'items', (select jsonb_agg(inverse[f * 4 + k + 1] order by k) from generate_series(0, 3) k))
      order by f) from generate_series(0, 3) f));
  end case;

  return jsonb_build_object('id', r.id, 'kind', r.kind, 'done', done,
      'points', case when done then points end, 'max', 3)
    || shows
    || jsonb_build_object('reveal', case when done then reveal
      || jsonb_build_object('explanation', r.explanation, 'evidence', to_jsonb(r.evidence)) end);
end $$;

/**
 * A day's rounds, drawn and kept on the first read of an open day: a missing word; a fact or a
 * line to place; a passage to order; who am I; and four groups. The fact and the line take
 * turns by the day, either standing in for the other when it has none left;
 * the rounds no day has used first, then any, in an order the day alone decides. Null when the
 * day is not open and was never drawn, or a place has no approved round.
 */
create or replace function public.challenge_draw(p_day date) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  picked uuid[];
  one uuid;
  even boolean := (p_day - date '2026-01-01') % 2 = 0;
  firsts text[];
  seconds text[];
begin
  select round_ids into picked from public.challenge_days where day = p_day;
  if picked is not null or not public.challenge_day_open(p_day) then return picked; end if;
  firsts := array['word', case when even then 'fact' else 'said' end,
    'order', 'whoami', 'groups'];
  seconds := array['word', case when even then 'said' else 'fact' end,
    'order', 'whoami', 'groups'];
  picked := '{}';
  for i in 1 .. 5 loop
    select q.id into one
    from public.challenge_rounds q
    where q.state = 'approved' and q.kind in (firsts[i], seconds[i])
    order by exists (select 1 from public.challenge_days cd where q.id = any (cd.round_ids)),
      q.kind <> firsts[i], md5(p_day::text || q.id::text)
    limit 1;
    if one is null then return null; end if;
    picked := picked || one;
  end loop;
  insert into public.challenge_days (day, round_ids) values (p_day, picked) on conflict (day) do nothing;
  select round_ids into picked from public.challenge_days where day = p_day;
  return picked;
end $$;
