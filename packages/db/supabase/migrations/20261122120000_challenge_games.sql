-- Challenges become rounds of different games, played move by move against the server.
--
-- A question with four choices was the only kind there was. Now a round is one of seven games:
-- `word` (the word missing from a verse), `fact` (what God says, asked of the matter itself),
-- `said` (who says a line the Quran quotes), `order` (four verses of a passage put back in
-- order), `root` (the three of eight Arabic words that share one root), `whoami` (a person or
-- place guessed from clues, each from a verse) and `groups` (sixteen tiles sorted into four
-- groups of four). A round's whole content, answer included, is its `body`, checked on the way in
-- by challenge_body_ok, so the rules below can trust it.
--
-- The rules live here alone. challenge_view judges a round against a list of moves and answers
-- what a player may see: the round without its answer, the moves so far with what each showed,
-- whether it is over, its points (three at most) and, once over, the answer, why and what shows
-- it. The apps draw that; they never judge. A day's try keeps its moves (challenge_move); practice
-- and a day that is over hand their moves in whole each time (challenge_try), since nothing of
-- theirs is kept but a signed-in player's history.
--
-- A day is five rounds: a missing word, a fact or a line to place, a passage to order or a root to
-- find, who am I, and four groups, the alternatives taking turns by the day. The rest is as before:
-- the boards rank the day's score, then time; a guest's try is claimed on signing in; what a
-- signed-in player scored poorly on comes back in practice first.
--
-- The questions of the first challenges, their days, tries and history go: the games start again
-- from nothing before launch, so nothing is carried over.

drop function public.challenge_set(date), public.challenge_start(date, uuid),
  public.challenge_answer(uuid, smallint), public.challenge_claim(uuid),
  public.challenge_board(text, date), public.challenge_practice(integer, text, uuid[]),
  public.challenge_mark(uuid, smallint), public.challenge_stats(),
  public.challenge_record(uuid, boolean), public.challenge_question_open(uuid),
  public.challenge_progress(public.challenge_attempts, uuid[]),
  public.challenge_result(public.challenge_attempts, uuid[], boolean),
  public.challenge_standing(date, integer, integer, timestamptz),
  public.challenge_marked(uuid[], smallint[]), public.challenge_shown(uuid[]),
  public.challenge_draw(date),
  public.save_challenge_question(uuid, text, text[], smallint, text, text[]),
  public.set_challenge_question_state(uuid, text);
drop table public.challenge_history, public.challenge_attempts, public.challenge_days,
  public.challenge_questions;

/** Whether a value is a list of `n` different strings, none blank, none longer than `maxlen`. */
create function public.challenge_strings(a jsonb, n integer, maxlen integer) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if a is null or jsonb_typeof(a) <> 'array' or jsonb_array_length(a) <> n then return false; end if;
  if exists (select 1 from jsonb_array_elements(a) e
    where jsonb_typeof(e) <> 'string' or length(btrim(e #>> '{}')) not between 1 and maxlen) then
    return false;
  end if;
  return (select count(distinct lower(btrim(e #>> '{}'))) from jsonb_array_elements(a) e) = n;
end $$;

/** Whether a value is a whole number from `lo` to `hi`. */
create function public.challenge_index_ok(v jsonb, lo integer, hi integer) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  return v is not null and jsonb_typeof(v) = 'number' and (v #>> '{}') ~ '^[0-9]+$'
    and (v #>> '{}')::integer between lo and hi;
end $$;

/** Whether a value is a verse key, "5:2". */
create function public.challenge_key_ok(v jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  return v is not null and jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^[0-9]{1,3}:[0-9]{1,3}$';
end $$;

/**
 * Whether a round's body holds what its game needs, so the rules never meet a malformed one.
 *
 * - word: `verse_key`, `prompt` (the verse with "_____" for the word), `choices` (four words),
 *   `answer` (0 to 3).
 * - fact: `prompt`, `choices` (four), `answer`.
 * - said: `quote` (the line), `verse_key` (where it is said), `choices` (four speakers), `answer`.
 * - order: `verses`, four `{key, text}` in their right order.
 * - root: `root` (its letters), `meaning`, `words`, eight `{arabic, english, key}` in the order
 *   shown, and `answer`, the three that share the root, ascending.
 * - whoami: `clues`, five `{text, verse_key}`, hardest first; `choices`, eight names; `answer`.
 * - groups: `groups`, four `{label, items}` of four items each, sixteen different items in all.
 */
create function public.challenge_body_ok(p_kind text, b jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  e jsonb;
  picks integer[];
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
  when 'root' then
    if jsonb_typeof(b->'root') <> 'string' or length(btrim(b->>'root')) not between 1 and 20
      or jsonb_typeof(b->'meaning') <> 'string' or length(b->>'meaning') > 300
      or jsonb_typeof(b->'words') <> 'array' or jsonb_array_length(b->'words') <> 8
      or jsonb_typeof(b->'answer') <> 'array' or jsonb_array_length(b->'answer') <> 3 then
      return false;
    end if;
    for e in select x from jsonb_array_elements(b->'words') x loop
      if jsonb_typeof(e->'arabic') <> 'string' or length(btrim(e->>'arabic')) not between 1 and 60
        or jsonb_typeof(e->'english') <> 'string' or length(btrim(e->>'english')) not between 1 and 80
        or not public.challenge_key_ok(e->'key') then
        return false;
      end if;
    end loop;
    if (select count(distinct btrim(x->>'arabic')) from jsonb_array_elements(b->'words') x) <> 8 then
      return false;
    end if;
    for e in select x from jsonb_array_elements(b->'answer') x loop
      if not public.challenge_index_ok(e, 0, 7) then return false; end if;
    end loop;
    select array_agg(x::integer order by o) into picks from jsonb_array_elements_text(b->'answer') with ordinality as t(x, o);
    return picks[1] < picks[2] and picks[2] < picks[3];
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

/** What makes two rounds the same: the words asked for a question, the whole body otherwise. */
create function public.challenge_signature(p_kind text, b jsonb) returns text
language sql immutable set search_path = '' as $$
  select md5(case
    when p_kind in ('word', 'fact') then lower(btrim(b->>'prompt'))
    when p_kind = 'said' then lower(btrim(b->>'quote')) || '|' || (b->>'verse_key')
    when p_kind = 'order' then b->'verses'->0->>'key'
    else b::text
  end);
$$;

create table public.challenge_rounds (
  id uuid primary key default public.uuid7(),
  kind text not null check (kind in ('word', 'fact', 'said', 'order', 'root', 'whoami', 'groups')),
  body jsonb not null,
  explanation text not null default '' check (length(explanation) <= 800),
  evidence text[] not null default '{}' check (cardinality(evidence) <= 12),
  state text not null default 'proposed' check (state in ('proposed', 'approved', 'retired')),
  model text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint challenge_rounds_body check (public.challenge_body_ok(kind, body))
);
comment on table public.challenge_rounds is 'The rounds of the daily challenges, each one of seven games: its content and answer (body), why, and the verses or passages that show it. Content, logged in content_changes; written ahead, approved or retired by an admin, read through the challenge functions, which never hand out an answer before the round is over.';
comment on column public.challenge_rounds.kind is 'word: the word missing from a verse. fact: a question on what God says. said: who says a quoted line. order: four verses put back in order. root: the three of eight Arabic words that share a root. whoami: a person or place guessed from clues. groups: sixteen tiles sorted into four groups.';
comment on column public.challenge_rounds.body is 'The round whole, answer included, in the shape its kind takes (challenge_body_ok).';
comment on column public.challenge_rounds.evidence is 'What shows the answer: verse keys ("5:2") or a Library place ("Appendix 1"), shown once the round is over.';
create unique index challenge_rounds_signature on public.challenge_rounds (kind, public.challenge_signature(kind, body));
create index challenge_rounds_approved on public.challenge_rounds (kind) where state = 'approved';

alter table public.challenge_rounds enable row level security;
revoke all on public.challenge_rounds from anon, authenticated;
create policy "Admins read challenge rounds" on public.challenge_rounds
  for select to authenticated using ((select public.has_role('admin')));
grant select on public.challenge_rounds to authenticated;
grant all on public.challenge_rounds to service_role;
grant select on public.challenge_rounds to drift_reader;
create trigger challenge_rounds_record_changes after insert or delete or update on public.challenge_rounds
  for each row execute function public.record_content_change();
create trigger challenge_rounds_refuse_truncate before truncate on public.challenge_rounds
  for each statement execute function public.refuse_content_truncate();

create table public.challenge_days (
  day date primary key,
  round_ids uuid[] not null check (cardinality(round_ids) between 1 and 10),
  created_at timestamptz not null default now()
);
comment on table public.challenge_days is 'Each day''s rounds, drawn on its first read and kept, so later approvals never change a day. Read and written through the challenge functions alone.';
alter table public.challenge_days enable row level security;
revoke all on public.challenge_days from anon, authenticated;
grant all on public.challenge_days to service_role;

create table public.challenge_attempts (
  id uuid primary key default public.uuid7(),
  day date not null references public.challenge_days (day),
  user_id uuid references auth.users (id) on delete cascade,
  moves jsonb not null default '[]' check (jsonb_typeof(moves) = 'array'),
  points smallint[] not null default '{}' check (cardinality(points) <= 10),
  score smallint not null default 0 check (score >= 0),
  ms integer not null default 0 check (ms >= 0),
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.challenge_attempts is 'Tries at a day: a player''s first, which the boards rank, or a guest''s, kept a week for them to claim on signing in. moves holds each round''s moves, points each finished round''s points. Read and written through the challenge functions alone.';
comment on column public.challenge_attempts.ms is 'From the try''s start to the end of its last round, by the server''s clock.';
create unique index challenge_attempts_player_day on public.challenge_attempts (user_id, day);
create index challenge_attempts_day on public.challenge_attempts (day, score desc, ms);
create index challenge_attempts_unclaimed on public.challenge_attempts (created_at) where user_id is null;
alter table public.challenge_attempts enable row level security;
revoke all on public.challenge_attempts from anon, authenticated;
grant all on public.challenge_attempts to service_role;

create table public.challenge_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  round_id uuid not null references public.challenge_rounds (id) on delete cascade,
  plays integer not null default 0 check (plays >= 0),
  points integer not null default 0 check (points between 0 and 3),
  run integer not null default 0 check (run >= 0),
  last_at timestamptz not null default now(),
  due_at timestamptz not null,
  primary key (user_id, round_id)
);
comment on table public.challenge_history is 'Each signed-in player''s rounds: how often played, the last points, the run of good rounds (two points or more), and when it is next due in practice. Written by challenge_move and challenge_try; read through challenge_practice and challenge_stats alone.';
create index challenge_history_round on public.challenge_history (round_id);
create index challenge_history_due on public.challenge_history (user_id, due_at);
alter table public.challenge_history enable row level security;
revoke all on public.challenge_history from anon, authenticated;
grant all on public.challenge_history to service_role;

/**
 * The order a round shows `n` things in: shown place s (from 1) holds the thing at index
 * result[s] (from 0). Decided by the seed alone, and never the order they are kept in, which is
 * the answer for `order`.
 */
create function public.challenge_shuffle(p_seed text, p_n integer) returns integer[]
language plpgsql immutable set search_path = '' as $$
declare
  perm integer[];
begin
  select array_agg(i order by md5(p_seed || ':' || i::text)) into perm from generate_series(0, p_n - 1) i;
  if perm = (select array_agg(i order by i) from generate_series(0, p_n - 1) i) then
    perm := perm[2:p_n] || perm[1:1];
  end if;
  return perm;
end $$;

/** A move's number from `lo` to `hi`, or the refusal a malformed move earns. */
create function public.challenge_move_index(v jsonb, lo integer, hi integer) returns integer
language plpgsql immutable set search_path = '' as $$
begin
  if not public.challenge_index_ok(v, lo, hi) then
    raise exception 'not a move this round takes' using errcode = '22023';
  end if;
  return (v #>> '{}')::integer;
end $$;

/** A move's `n` different numbers from `lo` to `hi`, ascending when `sorted`. */
create function public.challenge_move_indexes(v jsonb, n integer, lo integer, hi integer, sorted boolean)
returns integer[]
language plpgsql immutable set search_path = '' as $$
declare
  out integer[] := '{}';
  e jsonb;
begin
  if v is null or jsonb_typeof(v) <> 'array' or jsonb_array_length(v) <> n then
    raise exception 'not a move this round takes' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(v) x loop
    out := out || public.challenge_move_index(e, lo, hi);
  end loop;
  if (select count(distinct x) from unnest(out) x) <> n then
    raise exception 'not a move this round takes' using errcode = '22023';
  end if;
  if sorted then select array_agg(x order by x) into out from unnest(out) x; end if;
  return out;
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
 * - root: `{picks}`, three of the eight, three tries. Shows `words` (`{arabic, english}`), `tries`
 *   (`{picks, shared}`, how many of the picks share the root) and `left`. Scores as order does.
 *   Reveals `answer`, `root`, `meaning` and the words' `keys`.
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
create function public.challenge_view(r public.challenge_rounds, p_moves jsonb) returns jsonb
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
  answer integer[];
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

  when 'root' then
    select array_agg(x::integer order by o) into answer
      from jsonb_array_elements_text(b->'answer') with ordinality as t(x, o);
    for i in 0 .. total - 1 loop
      if done then raise exception 'the round is over' using errcode = '22023'; end if;
      picked := public.challenge_move_indexes(moves->i->'picks', 3, 0, 7, true);
      if exists (select 1 from jsonb_array_elements(tries) t where t->'picks' = to_jsonb(picked)) then
        raise exception 'tried already' using errcode = '22023';
      end if;
      j := (select count(*) from unnest(picked) x where x = any (answer));
      tries := tries || jsonb_build_array(jsonb_build_object('picks', to_jsonb(picked), 'shared', j));
      if j = 3 then done := true; points := 3 - i;
      elsif i = 2 then done := true; points := 0;
      end if;
    end loop;
    shows := jsonb_build_object(
      'words', (select jsonb_agg(jsonb_build_object('arabic', w->'arabic', 'english', w->'english') order by o)
        from jsonb_array_elements(b->'words') with ordinality as t(w, o)),
      'tries', tries, 'left', 3 - total);
    reveal := jsonb_build_object('answer', b->'answer', 'root', b->'root', 'meaning', b->'meaning',
      'keys', (select jsonb_agg(w->'key' order by o) from jsonb_array_elements(b->'words') with ordinality as t(w, o)));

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

/** Whether a round belongs to a day still open, whose answers are not out yet. */
create function public.challenge_round_open(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.challenge_days cd
    where p_id = any (cd.round_ids) and public.challenge_day_open(cd.day));
$$;

/**
 * A day's rounds, drawn and kept on the first read of an open day: a missing word; a fact or a
 * line to place; a passage to order or a root to find; who am I; and four groups. The two
 * alternatives take turns by the day, either standing in for the other when it has none left;
 * the rounds no day has used first, then any, in an order the day alone decides. Null when the
 * day is not open and was never drawn, or a place has no approved round.
 */
create function public.challenge_draw(p_day date) returns uuid[]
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
    case when even then 'order' else 'root' end, 'whoami', 'groups'];
  seconds := array['word', case when even then 'said' else 'fact' end,
    case when even then 'root' else 'order' end, 'whoami', 'groups'];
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

/** Rounds as a player sees them, each after its own moves in `p_moves` (none where it has none). */
create function public.challenge_views(p_ids uuid[], p_moves jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.challenge_view(q, coalesce(p_moves->(i.n::integer - 1), '[]'::jsonb))
    order by i.n), '[]'::jsonb)
  from unnest(p_ids) with ordinality as i(id, n)
  join public.challenge_rounds q on q.id = i.id;
$$;

/**
 * Where a finished try stands among the signed-in players' of its day: a higher score first,
 * then faster, then earlier. A guest's is where it would stand. With the number of players.
 */
create function public.challenge_standing(p_day date, p_score integer, p_ms integer, p_at timestamptz)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'rank', 1 + count(*) filter (where a.score > p_score
      or (a.score = p_score and a.ms < p_ms)
      or (a.score = p_score and a.ms = p_ms and a.created_at < p_at)),
    'players', count(*))
  from public.challenge_attempts a
  where a.day = p_day and a.user_id is not null and a.finished_at is not null;
$$;

/**
 * A finished try's result: `score` of `max`, each round's `points`, the time, whether it counts
 * (`counted`), a guest's `claim`, and where it stands (`rank`, `players`). Null while under way.
 */
create function public.challenge_result(p_attempt public.challenge_attempts, p_rounds integer)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when p_attempt.finished_at is not null then
    jsonb_build_object(
      'day', p_attempt.day, 'score', p_attempt.score, 'max', 3 * p_rounds, 'points', to_jsonb(p_attempt.points),
      'ms', p_attempt.ms, 'counted', p_attempt.user_id is not null,
      'claim', case when p_attempt.user_id is null then p_attempt.id end)
    || public.challenge_standing(p_attempt.day, p_attempt.score, p_attempt.ms, p_attempt.created_at)
  end;
$$;

/**
 * A day as a player sees it: `day`, `open`, `rounds` (each as challenge_view shows it, after the
 * try's moves), `attempt` (the try, or null before one is begun), `at` (the round being played,
 * the number finished) and `result` once the try is finished.
 */
create function public.challenge_sheet(p_day date, p_ids uuid[], p_attempt public.challenge_attempts)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'day', p_day, 'open', public.challenge_day_open(p_day),
    'rounds', public.challenge_views(p_ids, coalesce(p_attempt.moves, '[]'::jsonb)),
    'attempt', p_attempt.id, 'at', coalesce(cardinality(p_attempt.points), 0),
    'result', public.challenge_result(p_attempt, cardinality(p_ids)));
$$;

/**
 * A day's challenge for anyone, as challenge_sheet shows it: a signed-in player's own try once
 * begun, else no try. Today in UTC when no day is given. Null when there is no set that day.
 */
create function public.challenge_set(p_day date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d date := coalesce(p_day, (now() at time zone 'utc')::date);
  ids uuid[] := public.challenge_draw(d);
  mine public.challenge_attempts;
begin
  if ids is null then return null; end if;
  if auth.uid() is not null then
    select * into mine from public.challenge_attempts where user_id = auth.uid() and day = d;
  end if;
  return public.challenge_sheet(d, ids, mine);
end $$;

/**
 * Begins a try at an open day, or resumes one: a signed-in player's own; else the guest's try
 * named by `p_attempt`, which a player now signed in takes as theirs when they have none that
 * day; else a new one. Answers the day as challenge_sheet shows it. A day that is over is not
 * played for a try; its answers are out, and challenge_try judges its rounds.
 */
create function public.challenge_start(p_day date, p_attempt uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[] := public.challenge_draw(p_day);
  attempt public.challenge_attempts;
begin
  if ids is null or not public.challenge_day_open(p_day) then
    raise exception 'no challenge to play that day' using errcode = '22023';
  end if;
  -- A guest's try a week old was never claimed; it goes.
  delete from public.challenge_attempts where user_id is null and created_at < now() - interval '7 days';
  if auth.uid() is not null then
    select * into attempt from public.challenge_attempts where user_id = auth.uid() and day = p_day;
    if attempt.id is null and p_attempt is not null then
      update public.challenge_attempts set user_id = auth.uid()
        where id = p_attempt and day = p_day and user_id is null
        returning * into attempt;
    end if;
    if attempt.id is null then
      insert into public.challenge_attempts (day, user_id) values (p_day, auth.uid())
        on conflict (user_id, day) do nothing
        returning * into attempt;
      if attempt.id is null then
        select * into attempt from public.challenge_attempts where user_id = auth.uid() and day = p_day;
      end if;
    end if;
  else
    if p_attempt is not null then
      select * into attempt from public.challenge_attempts
        where id = p_attempt and day = p_day and user_id is null;
    end if;
    if attempt.id is null then
      insert into public.challenge_attempts (day) values (p_day) returning * into attempt;
    end if;
  end if;
  return public.challenge_sheet(p_day, ids, attempt);
end $$;

/**
 * Records a signed-in player's round: two points or more is a good round, due again after a day,
 * then three, seven, sixteen and thirty-five as the run grows; less is due again in ten minutes,
 * so it returns within the sitting. Nothing for a guest.
 */
create function public.challenge_record(p_round uuid, p_points integer) returns void
language sql security definer set search_path = '' as $$
  insert into public.challenge_history as h (user_id, round_id, plays, points, run, due_at)
  select auth.uid(), p_round, 1, p_points, case when p_points >= 2 then 1 else 0 end,
    now() + case when p_points >= 2 then interval '1 day' else interval '10 minutes' end
  where auth.uid() is not null
  on conflict (user_id, round_id) do update set
    plays = h.plays + 1,
    points = p_points,
    run = case when p_points >= 2 then h.run + 1 else 0 end,
    last_at = now(),
    due_at = now() + case when p_points < 2 then interval '10 minutes'
      else (array[interval '1 day', interval '3 days', interval '7 days', interval '16 days', interval '35 days'])
        [least(h.run + 1, 5)] end;
$$;

/**
 * Makes a move in a try's round being played, and judges it at once. A move stands. When the
 * round is over its points are kept and the next round is played; with the last, the try is
 * finished, timed from its start. Answers `index` (the round moved in), `round` (it after the
 * move, as challenge_view shows it), `done` (the try finished) and `result` with the last. A
 * finished try answers its result again. A signed-in player's try answers to them alone; a
 * guest's to whoever holds its id.
 */
create function public.challenge_move(p_attempt uuid, p_move jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  attempt public.challenge_attempts;
  ids uuid[];
  n integer;
  r public.challenge_rounds;
  played jsonb;
  view jsonb;
  over boolean;
begin
  if p_move is null or jsonb_typeof(p_move) <> 'object' then
    raise exception 'not a move this round takes' using errcode = '22023';
  end if;
  select * into attempt from public.challenge_attempts where id = p_attempt for update;
  if attempt.id is null or (attempt.user_id is not null and attempt.user_id is distinct from auth.uid()) then
    raise exception 'no such try' using errcode = '22023';
  end if;
  select round_ids into ids from public.challenge_days where day = attempt.day;
  if attempt.finished_at is not null then
    return jsonb_build_object('done', true, 'result', public.challenge_result(attempt, cardinality(ids)));
  end if;
  n := cardinality(attempt.points);
  select * into r from public.challenge_rounds where id = ids[n + 1];
  played := coalesce(attempt.moves->n, '[]'::jsonb) || jsonb_build_array(p_move);
  view := public.challenge_view(r, played);
  over := (view->>'done')::boolean;
  update public.challenge_attempts set
      moves = case when jsonb_array_length(moves) > n then jsonb_set(moves, array[n::text], played)
        else moves || jsonb_build_array(played) end,
      points = case when over then points || (view->>'points')::smallint else points end,
      score = score + case when over then (view->>'points')::smallint else 0 end,
      finished_at = case when over and n + 1 = cardinality(ids) then now() end,
      ms = case when over and n + 1 = cardinality(ids)
        then least((extract(epoch from now() - created_at) * 1000)::integer, 86400000) else 0 end
    where id = p_attempt
    returning * into attempt;
  if over then perform public.challenge_record(r.id, (view->>'points')::integer); end if;
  return jsonb_build_object('index', n, 'round', view, 'done', attempt.finished_at is not null,
    'result', public.challenge_result(attempt, cardinality(ids)));
end $$;

/**
 * Judges a round whose answers are out (not of a day still open), after `p_moves`, every move
 * made in it so far: practice, and a day that is over. Nothing is kept but a signed-in player's
 * history, recorded when the moves end the round.
 */
create function public.challenge_try(p_round uuid, p_moves jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.challenge_rounds;
  view jsonb;
begin
  select * into r from public.challenge_rounds where id = p_round and state = 'approved';
  if r.id is null or public.challenge_round_open(p_round) then
    raise exception 'a round that is not out yet' using errcode = '22023';
  end if;
  view := public.challenge_view(r, p_moves);
  -- The same moves sent again record nothing more.
  if (view->>'done')::boolean and not exists (select 1 from public.challenge_history
      where user_id = auth.uid() and round_id = r.id and last_at > now() - interval '1 minute') then
    perform public.challenge_record(r.id, (view->>'points')::integer);
  end if;
  return view;
end $$;

/**
 * A guest's finished try, claimed by the player now signed in: it counts on the boards when its
 * day is still open, it is not a week old, and they have no try of their own that day. Their day
 * as challenge_sheet shows it either way, or null while they have no try finished.
 */
create function public.challenge_claim(p_claim uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  attempt public.challenge_attempts;
  ids uuid[];
begin
  if auth.uid() is null then raise exception 'sign in to claim a try' using errcode = '42501'; end if;
  select * into attempt from public.challenge_attempts where id = p_claim;
  if attempt.id is null then return null; end if;
  if attempt.user_id is null and attempt.finished_at is not null and public.challenge_day_open(attempt.day)
    and attempt.created_at > now() - interval '7 days'
    and not exists (select 1 from public.challenge_attempts
      where user_id = auth.uid() and day = attempt.day) then
    update public.challenge_attempts set user_id = auth.uid() where id = p_claim and user_id is null;
  end if;
  select * into attempt from public.challenge_attempts
    where user_id = auth.uid() and day = attempt.day and finished_at is not null;
  if attempt.id is null then return null; end if;
  select round_ids into ids from public.challenge_days where day = attempt.day;
  return public.challenge_sheet(attempt.day, ids, attempt);
end $$;

/**
 * A board: 'day', the day's players by score, then time; 'week', the seven days to `p_day` by the
 * sum of both; 'streak', the days in a row each player has played to `p_day` or the day before.
 * The best fifty, then the viewer's own place when it is further down. Names are display names.
 */
create function public.challenge_board(p_board text, p_day date default null)
returns table (place integer, name text, score integer, ms bigint, viewer boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  d date := coalesce(p_day, (now() at time zone 'utc')::date);
begin
  if p_board not in ('day', 'week', 'streak') then
    raise exception 'no such board' using errcode = '22023';
  end if;
  return query
  with finished as (
    select a.* from public.challenge_attempts a
    where a.user_id is not null and a.finished_at is not null
  ),
  scored as (
    select a.user_id, sum(a.score)::integer as score, sum(a.ms)::bigint as ms, min(a.created_at) as at
    from finished a
    where p_board in ('day', 'week')
      and a.day between (case when p_board = 'day' then d else d - 6 end) and d
    group by a.user_id
    union all
    -- A run is the days played in a row; the one that reaches d or the day before is current.
    select r.user_id, count(*)::integer, 0::bigint, min(r.at)
    from (
      select a.user_id, a.day, a.created_at as at,
        a.day - (row_number() over (partition by a.user_id order by a.day))::integer as run
      from finished a
      where p_board = 'streak' and a.day <= d
    ) r
    group by r.user_id, r.run
    having max(r.day) >= d - 1
  ),
  placed as (
    select s.user_id, s.score, s.ms,
      (rank() over (order by s.score desc, s.ms, s.at))::integer as place
    from scored s
  )
  select p.place, coalesce(nullif(btrim(pr.display_name), ''), 'Anonymous'), p.score,
    case when p_board = 'streak' then null else p.ms end,
    coalesce(p.user_id = auth.uid(), false)
  from placed p
  left join public.profiles pr on pr.id = p.user_id
  where p.place <= 50 or p.user_id = auth.uid()
  order by p.place, pr.display_name;
end $$;

/**
 * Practice: up to `p_count` rounds (at most twenty), as challenge_view shows them before a move,
 * from every approved round but those of a day still open; of one kind when `p_kind` names it,
 * none of `p_exclude`. For a signed-in player, those due first, most overdue first, then those
 * never played, then the rest; at random within each.
 */
create function public.challenge_practice(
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
    where q.state = 'approved'
      and (p_kind is null or q.kind = p_kind)
      and not (q.id = any (coalesce(p_exclude, '{}')))
      and not public.challenge_round_open(q.id)
    order by tier, due nulls last, r
    limit greatest(1, least(coalesce(p_count, 10), 20))
  ) x;
$$;

/**
 * A signed-in player's totals: rounds played and played well (two points or more, each round as
 * it stands now), how many are due again, and the same by kind. Null for a guest.
 */
create function public.challenge_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'played', count(h.*), 'good', count(h.*) filter (where h.points >= 2),
    'due', count(h.*) filter (where h.due_at <= now() and not public.challenge_round_open(h.round_id)),
    'kinds', coalesce((
      select jsonb_object_agg(k.kind, jsonb_build_object('played', k.played, 'good', k.good))
      from (
        select q.kind, count(*) as played, count(*) filter (where h2.points >= 2) as good
        from public.challenge_history h2
        join public.challenge_rounds q on q.id = h2.round_id
        where h2.user_id = auth.uid()
        group by q.kind
      ) k), '{}'::jsonb)) end
  from public.challenge_history h
  where h.user_id = auth.uid();
$$;

/** An admin's edit of a round: its body, why and what shows it. The body is checked as written. */
create function public.save_challenge_round(p_id uuid, p_body jsonb, p_explanation text, p_evidence text[])
returns void
language plpgsql security definer set search_path = '' as $$
declare
  k text;
begin
  if not public.has_role('admin') then raise exception 'only an admin may edit a challenge' using errcode = '42501'; end if;
  select kind into k from public.challenge_rounds where id = p_id;
  if k is null then raise exception 'no such round' using errcode = '22023'; end if;
  if not public.challenge_body_ok(k, p_body) then
    raise exception 'not a round of its game' using errcode = '22023';
  end if;
  update public.challenge_rounds
    set body = p_body, explanation = btrim(coalesce(p_explanation, '')),
      evidence = coalesce(p_evidence, '{}'), updated_at = now()
    where id = p_id;
end $$;

/** An admin approves a round for the daily sets, retires it, or sends it back to proposed. */
create function public.set_challenge_round_state(p_id uuid, p_state text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may approve or retire a challenge' using errcode = '42501'; end if;
  if p_state not in ('proposed', 'approved', 'retired') then raise exception 'no such state' using errcode = '22023'; end if;
  update public.challenge_rounds set state = p_state, updated_at = now() where id = p_id;
  if not found then raise exception 'no such round' using errcode = '22023'; end if;
end $$;

-- A function is born executable by PUBLIC whatever the schema's defaults say. The helpers are the
-- functions' own; the browser calls the rest.
revoke all on function public.challenge_strings(jsonb, integer, integer),
  public.challenge_index_ok(jsonb, integer, integer), public.challenge_key_ok(jsonb),
  public.challenge_body_ok(text, jsonb), public.challenge_signature(text, jsonb),
  public.challenge_shuffle(text, integer), public.challenge_move_index(jsonb, integer, integer),
  public.challenge_move_indexes(jsonb, integer, integer, integer, boolean),
  public.challenge_view(public.challenge_rounds, jsonb), public.challenge_round_open(uuid),
  public.challenge_draw(date), public.challenge_views(uuid[], jsonb),
  public.challenge_standing(date, integer, integer, timestamptz),
  public.challenge_result(public.challenge_attempts, integer),
  public.challenge_sheet(date, uuid[], public.challenge_attempts),
  public.challenge_set(date), public.challenge_start(date, uuid), public.challenge_record(uuid, integer),
  public.challenge_move(uuid, jsonb), public.challenge_try(uuid, jsonb), public.challenge_claim(uuid),
  public.challenge_board(text, date), public.challenge_practice(integer, text, uuid[]),
  public.challenge_stats(), public.save_challenge_round(uuid, jsonb, text, text[]),
  public.set_challenge_round_state(uuid, text)
  from public, anon, authenticated;
grant execute on function public.challenge_set(date), public.challenge_start(date, uuid),
  public.challenge_move(uuid, jsonb), public.challenge_try(uuid, jsonb),
  public.challenge_board(text, date), public.challenge_practice(integer, text, uuid[]),
  public.challenge_stats()
  to anon, authenticated, service_role;
grant execute on function public.challenge_claim(uuid), public.save_challenge_round(uuid, jsonb, text, text[]),
  public.set_challenge_round_state(uuid, text)
  to authenticated, service_role;
-- The body check runs as whoever writes a row, the constraint calling it and its helpers.
grant execute on function public.challenge_strings(jsonb, integer, integer),
  public.challenge_index_ok(jsonb, integer, integer), public.challenge_key_ok(jsonb),
  public.challenge_body_ok(text, jsonb), public.challenge_signature(text, jsonb)
  to authenticated, service_role;
grant execute on function public.challenge_shuffle(text, integer),
  public.challenge_move_index(jsonb, integer, integer),
  public.challenge_move_indexes(jsonb, integer, integer, integer, boolean),
  public.challenge_view(public.challenge_rounds, jsonb), public.challenge_round_open(uuid),
  public.challenge_draw(date), public.challenge_views(uuid[], jsonb),
  public.challenge_standing(date, integer, integer, timestamptz),
  public.challenge_result(public.challenge_attempts, integer),
  public.challenge_sheet(date, uuid[], public.challenge_attempts), public.challenge_record(uuid, integer)
  to service_role;
