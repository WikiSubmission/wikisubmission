-- What a signed-in player has answered comes back to them: a question missed returns in practice
-- soon, one answered right returns later and later, so practice is learning rather than a draw.
--
-- challenge_history keeps, for each player and question, how often it was answered right and
-- wrong, the run of right answers, and when it is next due. Every answer a signed-in player gives,
-- in a day's try or in practice, is written there. Practice draws the questions due first, those
-- never answered next, then the rest, so a player meets what they missed before what they know.
-- challenge_mark marks a single answer of a question whose answers are out (practice and earlier
-- days) and records it, replacing challenge_check, which marked several and recorded nothing.
-- challenge_stats answers a player's totals for the card: answered, right, due, and by format.
-- A guest keeps nothing on the server; the client remembers what it can.

create table public.challenge_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.challenge_questions (id) on delete cascade,
  right_count integer not null default 0 check (right_count >= 0),
  wrong_count integer not null default 0 check (wrong_count >= 0),
  run integer not null default 0 check (run >= 0),
  last_right boolean not null,
  last_at timestamptz not null default now(),
  due_at timestamptz not null,
  primary key (user_id, question_id)
);
comment on table public.challenge_history is 'Each signed-in player''s answers to each question: how often right and wrong, the run of right answers, and when it is next due in practice. Written by challenge_answer and challenge_mark; read through challenge_practice and challenge_stats alone.';
create index challenge_history_question on public.challenge_history (question_id);
create index challenge_history_due on public.challenge_history (user_id, due_at);
alter table public.challenge_history enable row level security;
revoke all on public.challenge_history from anon, authenticated;
grant all on public.challenge_history to service_role;

/**
 * Records a signed-in player's answer: a miss is due again in ten minutes, so it returns within
 * the sitting; a right answer after a miss in a day, then three, seven, sixteen and thirty-five as
 * the run grows. Nothing for a guest.
 */
create function public.challenge_record(p_question uuid, p_right boolean) returns void
language sql security definer set search_path = '' as $$
  insert into public.challenge_history as h (user_id, question_id, right_count, wrong_count, run, last_right, due_at)
  select auth.uid(), p_question, case when p_right then 1 else 0 end, case when p_right then 0 else 1 end,
    case when p_right then 1 else 0 end, p_right,
    now() + case when p_right then interval '1 day' else interval '10 minutes' end
  where auth.uid() is not null
  on conflict (user_id, question_id) do update set
    right_count = h.right_count + case when p_right then 1 else 0 end,
    wrong_count = h.wrong_count + case when p_right then 0 else 1 end,
    run = case when p_right then h.run + 1 else 0 end,
    last_right = p_right,
    last_at = now(),
    due_at = now() + case when not p_right then interval '10 minutes'
      else (array[interval '1 day', interval '3 days', interval '7 days', interval '16 days', interval '35 days'])
        [least(h.run + 1, 5)] end;
$$;

/**
 * Marks one answer of a question whose answers are out (not of a day still open): whether it was
 * right, the right choice, why, and what shows it, and records it for a signed-in player.
 */
create function public.challenge_mark(p_id uuid, p_choice smallint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q public.challenge_questions;
begin
  if p_choice is null or p_choice not between 0 and 3 then
    raise exception 'one of the four choices' using errcode = '22023';
  end if;
  select * into q from public.challenge_questions where id = p_id and state = 'approved';
  if q.id is null or public.challenge_question_open(p_id) then
    raise exception 'a question that is not out yet' using errcode = '22023';
  end if;
  perform public.challenge_record(q.id, q.answer = p_choice);
  return jsonb_build_object('id', q.id, 'right', q.answer = p_choice, 'answer', q.answer,
    'chosen', p_choice, 'explanation', q.explanation, 'evidence', q.evidence);
end $$;

drop function public.challenge_check(uuid[], smallint[]);

-- A day's answer is recorded too, so a question missed in a day's five returns in practice.
create or replace function public.challenge_answer(p_attempt uuid, p_choice smallint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  attempt public.challenge_attempts;
  ids uuid[];
  n integer;
  q public.challenge_questions;
  right_choice boolean;
begin
  if p_choice is null or p_choice not between 0 and 3 then
    raise exception 'one of the four choices' using errcode = '22023';
  end if;
  select * into attempt from public.challenge_attempts where id = p_attempt for update;
  if attempt.id is null or (attempt.user_id is not null and attempt.user_id is distinct from auth.uid()) then
    raise exception 'no such try' using errcode = '22023';
  end if;
  select question_ids into ids from public.challenge_days where day = attempt.day;
  if attempt.finished_at is not null then
    return jsonb_build_object('done', true,
      'result', public.challenge_result(attempt, ids, attempt.user_id is not null));
  end if;
  n := cardinality(attempt.answers) + 1;
  select * into q from public.challenge_questions where id = ids[n];
  right_choice := q.answer = p_choice;
  update public.challenge_attempts
    set answers = answers || p_choice,
      correct = correct + case when right_choice then 1 else 0 end,
      finished_at = case when n = cardinality(ids) then now() end,
      ms = case when n = cardinality(ids)
        then least((extract(epoch from now() - created_at) * 1000)::integer, 86400000) else 0 end
    where id = p_attempt
    returning * into attempt;
  perform public.challenge_record(q.id, right_choice);
  return jsonb_build_object(
    'index', n - 1, 'right', right_choice, 'answer', q.answer, 'chosen', p_choice,
    'explanation', q.explanation, 'evidence', q.evidence,
    'done', attempt.finished_at is not null,
    'result', case when attempt.finished_at is not null
      then public.challenge_result(attempt, ids, attempt.user_id is not null) end);
end $$;

/**
 * Practice: `p_count` questions (at most twenty) without their answers, from every approved
 * question but those of a day still open; of one format when `p_format` names it, none of
 * `p_exclude`. For a signed-in player, those due first, most overdue first, then those never
 * answered, then the rest; at random within each.
 */
create or replace function public.challenge_practice(
  p_count integer default 10, p_format text default null, p_exclude uuid[] default '{}'
) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select public.challenge_shown(coalesce(array_agg(x.id order by x.tier, x.due, x.r), '{}'))
  from (
    select q.id,
      case when h.due_at <= now() then 0 when h.question_id is null then 1 else 2 end as tier,
      case when h.due_at <= now() then h.due_at end as due,
      random() as r
    from public.challenge_questions q
    left join public.challenge_history h on h.question_id = q.id and h.user_id = auth.uid()
    where q.state = 'approved'
      and (p_format is null or q.format = p_format)
      and not (q.id = any (coalesce(p_exclude, '{}')))
      and not public.challenge_question_open(q.id)
    order by tier, due nulls last, r
    limit greatest(1, least(coalesce(p_count, 10), 20))
  ) x;
$$;

/**
 * A signed-in player's totals: questions answered and answered right (each question once, as it
 * stands now), how many are due again, and the same by format. Null for a guest.
 */
create function public.challenge_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'answered', count(h.*), 'right', count(h.*) filter (where h.last_right),
    'due', count(h.*) filter (where h.due_at <= now() and not public.challenge_question_open(h.question_id)),
    'formats', coalesce((
      select jsonb_object_agg(f.format, jsonb_build_object('answered', f.answered, 'right', f.right_answers))
      from (
        select q.format, count(*) as answered, count(*) filter (where h2.last_right) as right_answers
        from public.challenge_history h2
        join public.challenge_questions q on q.id = h2.question_id
        where h2.user_id = auth.uid()
        group by q.format
      ) f), '{}'::jsonb)) end
  from public.challenge_history h
  where h.user_id = auth.uid();
$$;

revoke all on function public.challenge_record(uuid, boolean), public.challenge_mark(uuid, smallint),
  public.challenge_stats()
  from public, anon, authenticated;
grant execute on function public.challenge_mark(uuid, smallint), public.challenge_stats()
  to anon, authenticated, service_role;
grant execute on function public.challenge_record(uuid, boolean) to service_role;
