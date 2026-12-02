-- The Daily reading stops walking the Quran in order. Every day draws from one hand-written list of
-- passages chosen for their subject and topics across the Quran, with no shape to the week: a
-- passage day reads one passage whole, a topic day several. The journey goes from the clients,
-- and its kind from quran_days.
--
-- Before launch every day and every challenge round was cleared from production by a prod:run
-- edit, ahead of this migration, so the checks below hold every row. The order game's rounds went
-- with them: no round of it is left for a try or a history to name, so the kind leaves
-- challenge_rounds' check, and the draw, practice, the body check, the signature and the judging
-- lose what they kept for it.

alter table public.quran_days
  drop constraint quran_days_kind_check,
  add constraint quran_days_kind_check check (kind in ('passage', 'topic'));
comment on table public.quran_days is 'The day, one a date for everyone: its title (theme), kind (a passage or a topic), cover, passage, study, the verse and reminder the Daily verse sends, and its rounds. Content, written ahead and logged in content_changes; read by the Today page, the notify worker and the Quran front page.';
comment on column public.quran_days.kind is 'passage: one passage chosen for its subject, read whole. topic: a subject across the Quran, from several passages. Every day draws from one hand-written list, with no shape to the week.';

alter table public.challenge_rounds
  drop constraint challenge_rounds_kind_check,
  add constraint challenge_rounds_kind_check check (kind in ('word', 'fact', 'said', 'whoami', 'groups'));

/**
 * A day's rounds, in the order played, the live ones of its own: its first `rounds`, or null when
 * it holds fewer.
 */
create or replace function public.challenge_draw(p_day date) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case when cardinality(d.round_ids) >= d.rounds then d.round_ids[1:d.rounds] end
  from public.quran_days d
  where d.date = p_day;
$$;

/**
 * Practice: up to `p_count` rounds (at most twenty), as challenge_view shows them before a move,
 * from every live round but those a day or try still open holds; of one kind when `p_kind` names
 * it, none of `p_exclude`. For a signed-in player, those due first, then those never played, then
 * the rest; at random within each.
 */
create or replace function public.challenge_practice(
  p_count integer default 10, p_kind text default null, p_exclude uuid[] default '{}'
) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.challenge_view(x.q, '[]'::jsonb) order by x.tier, x.due, x.r), '[]'::jsonb)
  from (
    select q,
      case when h.due_at <= now() then 0 when h.round_id is null then 1 else 2 end as tier,
      case when h.due_at <= now() then h.due_at end as due,
      random() as r
    from public.challenge_rounds q
    left join public.challenge_history h on h.round_id = q.id and h.user_id = auth.uid()
    where q.removed_at is null
      and (p_kind is null or q.kind = p_kind)
      and not (q.id = any (coalesce(p_exclude, '{}')))
      and not public.challenge_round_open(q.id)
    order by tier, due nulls last, r
    limit greatest(1, least(coalesce(p_count, 10), 20))
  ) x;
$$;

/** What makes two rounds the same: the words asked for a question, the whole body otherwise. */
create or replace function public.challenge_signature(p_kind text, b jsonb) returns text
language sql immutable set search_path = '' as $$
  select md5(case
    when p_kind in ('word', 'fact') then lower(btrim(b->>'prompt'))
    when p_kind = 'said' then lower(btrim(b->>'quote')) || '|' || (b->>'verse_key')
    else b::text
  end);
$$;

/**
 * Whether a round's body holds what its game needs, so the rules never meet a malformed one.
 *
 * - word: `verse_key`, `prompt` (the verse with "_____" for the word), `choices` (four words),
 *   `answer` (0 to 3).
 * - fact: `prompt`, `choices` (four), `answer`.
 * - said: `quote` (the line), `verse_key` (where it is said), `choices` (four speakers), `answer`.
 * - whoami: `clues`, five `{text, verse_key}`, hardest first; `choices`, eight names; `answer`.
 * - groups: `groups`, three `{label, items}` of three items each, nine different items in all.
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
    if jsonb_typeof(b->'groups') <> 'array' or jsonb_array_length(b->'groups') <> 3 then return false; end if;
    for e in select x from jsonb_array_elements(b->'groups') x loop
      if jsonb_typeof(e->'label') <> 'string' or length(btrim(e->>'label')) not between 1 and 120
        or not public.challenge_strings(e->'items', 3, 40) then
        return false;
      end if;
    end loop;
    return (select count(distinct lower(btrim(i #>> '{}')))
      from jsonb_array_elements(b->'groups') g, jsonb_array_elements(g->'items') i) = 9;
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
 * - whoami: `{guess}`, one of the eight `choices`, or `{clue: true}` for the next clue. One clue
 *   shows at first; a wrong guess shows the next too, and a third wrong guess ends the round. Shows
 *   `clues` (their text), `choices`, `guesses`, `left` (wrong guesses left) and `more` (a clue still
 *   hidden). Right with one or two clues shown is three, with three two, with more one. Reveals
 *   `answer` and every clue with its `verse_key`.
 * - groups: `{items, group?}`, three of the nine shown, none of a group found, and the name they
 *   were put under (`group`, an index of `labels`), when the player sorts into named slots; then
 *   only that group counts, and `away` is two of the three under it. Shows `labels` (the three
 *   groups' names, from the start, so the player sorts by what they know), `items`, `found`
 *   (`{group, label, items}` in the order found; the last group falls into place on its own),
 *   `tries` (`{items, away, group?, wrong?}`, each wrong one, `away` when two of the three
 *   belonged together, and under a name `wrong`, the tiles of the three that are not of it, so a
 *   miss gives back only those),
 *   `mistakes` and `left` (mistakes left, of three). Solved with no mistake is three, one is two,
 *   two is one; three mistakes end it at none. Reveals `groups`, `{label, items}` each.
 *
 * Any game takes `{"skip": true}` as the last move of a round not yet over: it ends the round at
 * no points, whatever was spent, and reveals it as a round lost.
 *
 * Refuses a malformed move, a move once the round is over (a skip included, and any after one),
 * and a guess or a try repeated.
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
  tries jsonb := '[]'::jsonb;
  shown_clues integer := 1;
  wrong integer := 0;
  guesses integer[] := '{}';
  found integer[] := '{}';
  groups_of integer[];
  g integer;
  mistakes integer := 0;
  named integer;
  skipped boolean := false;
begin
  if jsonb_typeof(moves) <> 'array' then
    raise exception 'moves are a list' using errcode = '22023';
  end if;
  total := jsonb_array_length(moves);
  -- A skip stands only last; the game judges the moves before it, and the round must still be on.
  if exists (select 1 from jsonb_array_elements(moves) with ordinality as t(x, o)
      where x = '{"skip": true}'::jsonb and o < total) then
    raise exception 'the round is over' using errcode = '22023';
  end if;
  if total > 0 and moves->(total - 1) = '{"skip": true}'::jsonb then
    skipped := true;
    total := total - 1;
  end if;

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
      -- The name the three were put under, when the player chose one; then only that group counts.
      named := case when moves->i ? 'group' then public.challenge_move_index(moves->i->'group', 0, 2) end;
      select array_agg(perm[x + 1] / 3) into groups_of from unnest(picked) x;
      if exists (select 1 from unnest(groups_of) x where x = any (found)) or named = any (found) then
        raise exception 'a group found already' using errcode = '22023';
      end if;
      if exists (select 1 from jsonb_array_elements(tries) t
          where t->'items' = to_jsonb(picked) and (t->'group') is not distinct from to_jsonb(named)) then
        raise exception 'tried already' using errcode = '22023';
      end if;
      if named is not null then
        j := (select count(*) from unnest(groups_of) x where x = named);
      else
        select max(c) into j from (select count(*) as c from unnest(groups_of) x group by x) counts;
      end if;
      if j = 3 then
        found := found || coalesce(named, groups_of[1]);
        if cardinality(found) = 2 then
          select g2 into g from generate_series(0, 2) g2 where not (g2 = any (found));
          found := found || g;
          done := true;
          points := case when mistakes = 0 then 3 when mistakes = 1 then 2 else 1 end;
        end if;
      else
        mistakes := mistakes + 1;
        tries := tries || jsonb_build_array(jsonb_build_object('items', to_jsonb(picked), 'away', j = 2)
          || case when named is not null then jsonb_build_object('group', named,
            'wrong', (select jsonb_agg(x order by x) from unnest(picked) x where perm[x + 1] / 3 <> named))
            else '{}'::jsonb end);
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

  if skipped then
    if done then raise exception 'the round is over' using errcode = '22023'; end if;
    done := true;
    points := 0;
  end if;

  return jsonb_build_object('id', r.id, 'kind', r.kind, 'done', done,
      'points', case when done then points end, 'max', 3)
    || shows
    || jsonb_build_object('reveal', case when done then reveal
      || jsonb_build_object('explanation', r.explanation, 'evidence', to_jsonb(r.evidence)) end);
end $$;
