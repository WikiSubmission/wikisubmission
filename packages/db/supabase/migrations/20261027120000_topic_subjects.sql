-- A theme or a figure is a Library topic: one identity and one page for a subject, in place of
-- two lists in code and a page found by its artwork. A topic's kind says what it is; a theme or a
-- figure carries the passages its page opens with, in order. Content: logged, never truncated.
-- The kinds and the passages are set in production with `pnpm db prod:run`.

alter table public.library_topics
  add column kind text not null default 'topic' check (kind in ('topic', 'theme', 'figure'));
comment on column public.library_topics.kind is 'What the topic is: a Library topic, or one of the Quran''s themes or figures, which open on their passages.';

create table public.library_topic_passages (
  topic_id uuid not null references public.library_topics (id) on delete cascade,
  position integer not null check (position >= 1),
  -- A verse or a range within one sura: "2:153", "12:4-6".
  ref text not null check (ref ~ '^[0-9]{1,3}:[0-9]{1,3}(-[0-9]{1,3})?$'),
  primary key (topic_id, position)
);
comment on table public.library_topic_passages is 'The passages a theme''s or a figure''s page opens with, in reading order.';

alter table public.library_topic_passages enable row level security;
create policy "Readers see topic passages" on public.library_topic_passages for select to anon, authenticated
  using (true);
grant select on public.library_topic_passages to anon, authenticated, drift_reader;
grant all on public.library_topic_passages to service_role;

create trigger library_topic_passages_record_changes after insert or delete or update on public.library_topic_passages
  for each row execute function public.record_content_change();
create trigger library_topic_passages_refuse_truncate before truncate on public.library_topic_passages
  for each statement execute function public.refuse_content_truncate();

-- A topic with passages has a page even with no work filed under it (Elisha, Zal-Kifl).
drop policy "Readers see topics in use" on public.library_topics;
create policy "Readers see topics in use" on public.library_topics for select to anon, authenticated
  using (
    exists (
      select 1 from public.library_work_topics m
      where m.topic_id = library_topics.id and public.library_work_visible(m.work_id)
    )
    or exists (select 1 from public.library_topic_passages p where p.topic_id = library_topics.id)
  );

-- The counts carry the kind and how many passages a topic opens with.
drop function public.library_topic_counts();
create function public.library_topic_counts()
  returns table (topic_id uuid, slug text, title text, kind text, positions bigint, works bigint, passages bigint)
  language sql stable security definer
  set search_path = ''
  as $$
  with seen as (
    select id from public.library_works where status = 'published' and access = 'public'
  ),
  held as (
    select pt.topic_id, count(*) as n
    from public.ai_position_topics pt
    join public.ai_positions p on p.id = pt.position_id and p.state = 'approved'
    join seen w on w.id = p.work_id
    where exists (select 1 from public.ai_position_evidence e where e.position_id = p.id and e.state = 'valid')
    group by pt.topic_id
  ),
  filed as (
    select wt.topic_id, count(*) as n
    from public.library_work_topics wt
    join seen w on w.id = wt.work_id
    group by wt.topic_id
  ),
  opened as (
    select topic_id, count(*) as n from public.library_topic_passages group by topic_id
  )
  select t.id, t.slug, t.title, t.kind, coalesce(h.n, 0), coalesce(f.n, 0), coalesce(o.n, 0)
  from public.library_topics t
  left join held h on h.topic_id = t.id
  left join filed f on f.topic_id = t.id
  left join opened o on o.topic_id = t.id;
$$;
revoke all on function public.library_topic_counts() from public;
grant execute on function public.library_topic_counts() to anon, authenticated, service_role;

-- A shelf card names the topic it opens; the unused figure column goes.
alter table public.quran_suggestions drop column figure;
alter table public.quran_suggestions
  add column topic_id uuid references public.library_topics (id) on delete set null;
create index quran_suggestions_topic_id_idx on public.quran_suggestions (topic_id);

create or replace function public.replace_quran_suggestions(p_batch jsonb, p_expected integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if jsonb_typeof(p_batch) is distinct from 'array' then
    raise exception 'a batch is a JSON array of cards, got %', coalesce(jsonb_typeof(p_batch), 'nothing');
  end if;
  if p_expected is null then
    raise exception 'a batch needs the number of cards it is expected to hold, got null';
  end if;
  if jsonb_array_length(p_batch) <> p_expected then
    raise exception 'a batch is exactly % cards, got %', p_expected, jsonb_array_length(p_batch);
  end if;
  -- The stack's safeupdate guard wants a clause on every delete; the primary key is never null.
  delete from public.quran_suggestions where slot is not null;
  insert into public.quran_suggestions
    (slot, section, kind, title, note, topic_id, chapter_number, verse_number, appendix_number, query, position, generated_at)
  select r.slot, r.section, r.kind, r.title, r.note, r.topic_id, r.chapter_number, r.verse_number,
    r.appendix_number, r.query, r.position, now()
  from jsonb_to_recordset(p_batch) as r(
    slot text, section text, kind text, title text, note text, topic_id uuid,
    chapter_number integer, verse_number integer, appendix_number integer, query text, position integer
  );
  get diagnostics n = row_count;
  if n <> p_expected then
    raise exception 'inserted % of % cards', n, p_expected;
  end if;
  return n;
end
$$;

-- The worker no longer reads a card's passages back each night: they are checked when written.
alter table public.quran_suggestion_runs drop column checked;

-- A figure is a prophet or a messenger, and every name for one says figure: the shelf, the
-- account and its prompt. The shelves are the worker's, rewritten here. The accounts and the
-- prompt are content, so the account's check names the new kind for every row written from now on
-- (not valid), and the operator's pnpm db prod:run rewrites the stored rows.
alter table public.quran_suggestions drop constraint quran_suggestions_section_check;
update public.quran_suggestions
  set section = 'figures', slot = replace(slot, 'prophet-', 'figure-')
  where section = 'prophets';
alter table public.quran_suggestions add constraint quran_suggestions_section_check
  check (section in ('today', 'themes', 'figures', 'questions', 'begin', 'appendices'));
comment on column public.quran_suggestions.section is 'today | themes | figures | questions | begin | appendices. The shelf the card sits on.';
comment on column public.quran_suggestions.topic_id is 'The theme or figure a themes or figures card opens.';

alter table public.quran_overviews drop constraint quran_overviews_kind_check;
alter table public.quran_overviews alter column kind set default 'figure';
alter table public.quran_overviews add constraint quran_overviews_kind_check
  check (kind in ('figure', 'theme', 'sura', 'document')) not valid;
comment on table public.quran_overviews is 'The AI account at the head of a page: each figure''s, each theme''s, each sura''s, and the introduction''s and each appendix''s. Written by the ai service.';
