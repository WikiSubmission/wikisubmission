-- "Which sura is this verse from?" is no longer a challenge. It asked where a verse is written
-- rather than what God says in it, which is not what the challenges are for. The questions left
-- are the word a verse is missing and a question on what the Quran says, so a day's five are two
-- of the first and three of the second.
--
-- Its questions are content and leave production by pnpm db prod:run before this runs, with the
-- days still open drawn again; a format the table still held would refuse the narrower check.

alter table public.challenge_questions drop constraint challenge_questions_format_check;
alter table public.challenge_questions
  add constraint challenge_questions_format_check check (format in ('word', 'fact'));
comment on column public.challenge_questions.format is 'word: the word missing from the verse in the prompt. fact: a question on what the Quran and the Library say.';

/**
 * A day's questions, drawn and kept on the first read of an open day: five, two missing words and
 * three facts where the pool allows, the approved questions no day has used first, in an order
 * the day alone decides. Null when the day is not open and was never drawn, or there are not
 * five approved questions.
 */
create or replace function public.challenge_draw(p_day date) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  picked uuid[];
  want constant integer := 5;
begin
  select question_ids into picked from public.challenge_days where day = p_day;
  if picked is not null or not public.challenge_day_open(p_day) then return picked; end if;
  with used as (
    select distinct unnest(question_ids) as id from public.challenge_days
  ),
  pool as (
    select q.id, q.format, (u.id is not null) as used,
      row_number() over (partition by q.format order by (u.id is not null), md5(p_day::text || q.id::text)) as nth
    from public.challenge_questions q
    left join used u on u.id = q.id
    where q.state = 'approved'
  ),
  -- Two words and three facts first, then whatever is left, unused before used.
  ranked as (
    select p.id,
      case when (p.format = 'word' and p.nth <= 2) or (p.format = 'fact' and p.nth <= 3)
        then 0 else 1 end as tier,
      p.used
    from pool p
  ),
  chosen as (
    select r.id from ranked r order by r.tier, r.used, md5(p_day::text || r.id::text) limit want
  )
  select array_agg(c.id order by md5(p_day::text || 'order' || c.id::text)) into picked from chosen c;
  if coalesce(cardinality(picked), 0) < want then return null; end if;
  insert into public.challenge_days (day, question_ids) values (p_day, picked)
    on conflict (day) do nothing;
  select question_ids into picked from public.challenge_days where day = p_day;
  return picked;
end $$;
