-- AI positions (docs/Features/ai-positions.md): reviewed statements of what a Library work
-- explicitly supports, each with the quotes that support it, where each quote sits in the work
-- (the text part, or the block of a Quran document) and a hash of that part as it was read.
-- A position is a claim about source material, so it keeps one step of a person's judgment: it
-- arrives proposed, an admin approves or retires it on its sheet, and SubmissionAI starts from
-- the approved ones whose quotes still match the text. The statements, their evidence and their
-- topics are content; the vectors the service searches them by are runtime data.

create table public.ai_positions (
  id uuid primary key default public.uuid7(),
  work_id uuid not null references public.library_works (id),
  statement text not null check (length(btrim(statement)) between 1 and 600),
  -- Whose words establish it: his own, a verse he cites, another speaker or writer.
  voice text not null default 'khalifa' check (voice in ('khalifa', 'quran', 'other')),
  state text not null default 'proposed' check (state in ('proposed', 'approved', 'retired')),
  -- The model that drafted it, or empty for one a person wrote.
  model text not null default '',
  revision integer not null default 1,
  search tsvector generated always as (to_tsvector('english', statement)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.ai_positions is 'Statements of what a Library work explicitly supports, proposed by a model or a person, approved or retired by an admin. Served to SubmissionAI once approved with a quote that still matches the text.';
create index ai_positions_work on public.ai_positions (work_id);
create index ai_positions_state on public.ai_positions (state);
create index ai_positions_search on public.ai_positions using gin (search);
-- One statement per work, whichever request wrote it.
create unique index ai_positions_work_statement on public.ai_positions (work_id, md5(lower(btrim(statement))));

create table public.ai_position_evidence (
  id uuid primary key default public.uuid7(),
  position_id uuid not null references public.ai_positions (id),
  -- The part of the work's text: library_text_parts.position, or the block of a Quran document.
  part integer not null check (part >= 0),
  -- Where the part sits, as the Library says it: a page, a moment of a recording.
  location text not null default '',
  -- SHA-256 of the part's text as the quote was read, to notice an edit since.
  part_hash text not null default '',
  quote text not null check (length(btrim(quote)) between 1 and 1000),
  voice text not null default 'khalifa' check (voice in ('khalifa', 'quran', 'other')),
  -- Whether the quote is still in its part word for word; a changed text sets it to recheck.
  state text not null default 'valid' check (state in ('valid', 'invalid', 'recheck')),
  checked_at timestamptz not null default now()
);
comment on table public.ai_position_evidence is 'A quote that supports a position, word for word from one part of its work. Only a valid one is served.';
create index ai_position_evidence_position on public.ai_position_evidence (position_id);

create table public.ai_position_topics (
  position_id uuid not null references public.ai_positions (id),
  topic_id uuid not null references public.library_topics (id),
  primary key (position_id, topic_id)
);
comment on table public.ai_position_topics is 'The Library topics a position belongs to.';
create index ai_position_topics_topic on public.ai_position_topics (topic_id);

-- Runtime: the statement embedded for the service's search, kept while the statement is unchanged.
create table public.ai_position_vectors (
  position_id uuid primary key references public.ai_positions (id) on delete cascade,
  statement_hash text not null,
  embedding extensions.vector(768) not null,
  embedding_model text not null,
  embedded_at timestamptz not null default now()
);
comment on table public.ai_position_vectors is 'An approved position''s statement embedded for search; runtime data the index run keeps current.';
create index ai_position_vectors_embedding on public.ai_position_vectors using hnsw (embedding extensions.vector_cosine_ops);

alter table public.ai_positions enable row level security;
alter table public.ai_position_evidence enable row level security;
alter table public.ai_position_topics enable row level security;
alter table public.ai_position_vectors enable row level security;

create policy "Staff read positions" on public.ai_positions for select to authenticated
  using ((select public.has_role('contributor')));
create policy "Staff read evidence" on public.ai_position_evidence for select to authenticated
  using ((select public.has_role('contributor')));
create policy "Staff read position topics" on public.ai_position_topics for select to authenticated
  using ((select public.has_role('contributor')));

grant select on public.ai_positions, public.ai_position_evidence, public.ai_position_topics to authenticated;
grant all on public.ai_positions, public.ai_position_evidence, public.ai_position_topics, public.ai_position_vectors to service_role;
grant select on public.ai_positions, public.ai_position_evidence, public.ai_position_topics to drift_reader;

-- The content tables: logged, never truncated.
create trigger ai_positions_record_changes after insert or delete or update on public.ai_positions
  for each row execute function public.record_content_change();
create trigger ai_positions_refuse_truncate before truncate on public.ai_positions
  for each statement execute function public.refuse_content_truncate();
create trigger ai_position_evidence_record_changes after insert or delete or update on public.ai_position_evidence
  for each row execute function public.record_content_change();
create trigger ai_position_evidence_refuse_truncate before truncate on public.ai_position_evidence
  for each statement execute function public.refuse_content_truncate();
create trigger ai_position_topics_record_changes after insert or delete or update on public.ai_position_topics
  for each row execute function public.record_content_change();
create trigger ai_position_topics_refuse_truncate before truncate on public.ai_position_topics
  for each statement execute function public.refuse_content_truncate();

-- Words only, one space, lower case: how a quote is matched to its part, as the writer matches it.
create or replace function public.ai_flat(p_text text) returns text
  language sql immutable
  set search_path = ''
  as $$
  select btrim(regexp_replace(regexp_replace(lower(translate(coalesce(p_text, ''), '‘’“”', '''''""')), '[^a-z0-9'' ]+', ' ', 'g'), '\s+', ' ', 'g'));
$$;
revoke all on function public.ai_flat(text) from public;
grant execute on function public.ai_flat(text) to service_role, authenticated;

-- Whether a quote is in a text word for word, past case, punctuation and spacing.
create or replace function public.ai_quote_found(p_quote text, p_body text) returns boolean
  language sql immutable
  set search_path = ''
  as $$
  select public.ai_flat(p_quote) <> '' and position(public.ai_flat(p_quote) in public.ai_flat(p_body)) > 0;
$$;
revoke all on function public.ai_quote_found(text, text) from public;
grant execute on function public.ai_quote_found(text, text) to service_role, authenticated;

-- One part of a work's text: a text part of its own, or, for a work that stands for a Quran
-- document, a block of that document. Null when there is no such part.
create or replace function public.ai_part_body(p_work uuid, p_part integer) returns text
  language sql stable security definer
  set search_path = ''
  as $$
  select coalesce(
    (select p.body from public.library_text_parts p where p.work_id = p_work and p.position = p_part),
    (select b.plain from public.library_works w
      join public.quran_document_blocks b on b.document = w.domain_ref->>'key' and b.position = p_part
      where w.id = p_work and w.domain_ref->>'kind' = 'document'));
$$;
revoke all on function public.ai_part_body(uuid, integer) from public;
grant execute on function public.ai_part_body(uuid, integer) to service_role;

-- Where a part sits, as a reader says it: a page, a moment of a recording, else its number.
create or replace function public.ai_part_location(p_work uuid, p_part integer) returns text
  language sql stable security definer
  set search_path = ''
  as $$
  select coalesce(
    (select case p.location_kind
        when 'time' then floor(p.start_seconds / 60)::text || ':' || lpad(floor(p.start_seconds - 60 * floor(p.start_seconds / 60))::text, 2, '0')
        when 'page' then 'page ' || p.page
        when 'verse' then p.chapter || ':' || p.verse
        when 'footnote' then 'footnote ' || p.chapter || ':' || p.verse
        else 'part ' || p.position end
      from public.library_text_parts p where p.work_id = p_work and p.position = p_part),
    (select 'page ' || b.page from public.library_works w
      join public.quran_document_blocks b on b.document = w.domain_ref->>'key' and b.position = p_part
      where w.id = p_work and w.domain_ref->>'kind' = 'document'),
    'part ' || p_part);
$$;
revoke all on function public.ai_part_location(uuid, integer) from public;
grant execute on function public.ai_part_location(uuid, integer) to service_role;

-- Checks every quote of a work's positions against the text as it is now.
create or replace function public.recheck_ai_evidence(p_work uuid) returns void
  language sql security definer
  set search_path = ''
  as $$
  update public.ai_position_evidence e set
    state = case when public.ai_quote_found(e.quote, public.ai_part_body(p.work_id, e.part)) then 'valid' else 'invalid' end,
    checked_at = now()
  from public.ai_positions p
  where p.id = e.position_id and p.work_id = p_work;
$$;
revoke all on function public.recheck_ai_evidence(uuid) from public;
grant execute on function public.recheck_ai_evidence(uuid) to service_role;

-- A work's text changed: its positions' quotes are checked again at once, so an edit never leaves
-- a quote served that the text no longer holds. Statement triggers, as the Quran's are; each
-- reads only the transition table its operation has.
create or replace function public.ai_evidence_text_changed() returns trigger
  language plpgsql security definer
  set search_path = ''
  as $$
declare w uuid; keys text[];
begin
  if current_setting('ws.load', true) = 'local' then return null; end if;
  if tg_table_name = 'library_text_parts' then
    if tg_op = 'INSERT' then
      select array_agg(distinct work_id::text) into keys from new_rows;
    elsif tg_op = 'DELETE' then
      select array_agg(distinct work_id::text) into keys from old_rows;
    else
      select array_agg(distinct work_id::text) into keys from (
        select work_id from new_rows union select work_id from old_rows) x;
    end if;
    for w in select distinct k::uuid from unnest(coalesce(keys, '{}')) k
    loop perform public.recheck_ai_evidence(w); end loop;
  else
    if tg_op = 'INSERT' then
      select array_agg(distinct document) into keys from new_rows;
    elsif tg_op = 'DELETE' then
      select array_agg(distinct document) into keys from old_rows;
    else
      select array_agg(distinct document) into keys from (
        select document from new_rows union select document from old_rows) x;
    end if;
    for w in
      select lw.id from public.library_works lw
      where lw.domain_ref->>'kind' = 'document' and lw.domain_ref->>'key' = any(coalesce(keys, '{}'))
    loop perform public.recheck_ai_evidence(w); end loop;
  end if;
  return null;
end $$;
revoke all on function public.ai_evidence_text_changed() from public;
grant all on function public.ai_evidence_text_changed() to service_role;

create trigger library_text_parts_evidence_added after insert on public.library_text_parts
  referencing new table as new_rows for each statement execute function public.ai_evidence_text_changed();
create trigger library_text_parts_evidence_changed after update on public.library_text_parts
  referencing old table as old_rows new table as new_rows for each statement execute function public.ai_evidence_text_changed();
create trigger library_text_parts_evidence_removed after delete on public.library_text_parts
  referencing old table as old_rows for each statement execute function public.ai_evidence_text_changed();
create trigger quran_document_blocks_evidence_added after insert on public.quran_document_blocks
  referencing new table as new_rows for each statement execute function public.ai_evidence_text_changed();
create trigger quran_document_blocks_evidence_changed after update on public.quran_document_blocks
  referencing old table as old_rows new table as new_rows for each statement execute function public.ai_evidence_text_changed();
create trigger quran_document_blocks_evidence_removed after delete on public.quran_document_blocks
  referencing old table as old_rows for each statement execute function public.ai_evidence_text_changed();

-- A position's revision moves with every change to it or its evidence, so a stale sheet cannot
-- approve a text it did not see.
create or replace function public.ai_position_touch(p_id uuid, p_revision integer) returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  update public.ai_positions set revision = revision + 1, updated_at = now()
    where id = p_id and (p_revision is null or revision = p_revision);
  if not found then raise exception 'changed since this editor opened'; end if;
end $$;
revoke all on function public.ai_position_touch(uuid, integer) from public;
grant execute on function public.ai_position_touch(uuid, integer) to service_role;

-- A contributor writes or corrects a statement. A new one arrives proposed, for the work named;
-- a statement changed on an approved position returns it to proposed, since the claim changed.
create or replace function public.save_ai_position(p_id uuid, p_revision integer, p_data jsonb) returns uuid
  language plpgsql security definer
  set search_path = ''
  as $$
declare result uuid := p_id; next_statement text; next_voice text;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may write positions'; end if;
  next_statement := nullif(btrim(regexp_replace(coalesce(p_data->>'statement', ''), '\s+', ' ', 'g')), '');
  next_voice := p_data->>'voice';
  if next_voice is not null and next_voice not in ('khalifa', 'quran', 'other') then
    raise exception 'the voice is his, the Quran''s or another''s';
  end if;
  if result is null then
    if next_statement is null then raise exception 'a statement is required'; end if;
    if not exists (select 1 from public.library_works where id = (p_data->>'work')::uuid) then
      raise exception 'no such work';
    end if;
    insert into public.ai_positions (work_id, statement, voice)
      values ((p_data->>'work')::uuid, next_statement, coalesce(next_voice, 'khalifa'))
      returning id into result;
  else
    perform public.ai_position_touch(result, p_revision);
    update public.ai_positions set
      statement = coalesce(next_statement, statement),
      voice = coalesce(next_voice, voice),
      state = case when next_statement is not null and next_statement <> statement and state = 'approved'
        then 'proposed' else state end
      where id = result;
  end if;
  return result;
end $$;
revoke all on function public.save_ai_position(uuid, integer, jsonb) from public;
grant execute on function public.save_ai_position(uuid, integer, jsonb) to service_role, authenticated;

-- Files a position under a topic, or takes it out.
create or replace function public.set_ai_position_topic(p_id uuid, p_topic uuid, p_on boolean) returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may file positions'; end if;
  if p_on then
    insert into public.ai_position_topics (position_id, topic_id) values (p_id, p_topic) on conflict do nothing;
  else
    delete from public.ai_position_topics where position_id = p_id and topic_id = p_topic;
  end if;
  perform public.ai_position_touch(p_id, null);
end $$;
revoke all on function public.set_ai_position_topic(uuid, uuid, boolean) from public;
grant execute on function public.set_ai_position_topic(uuid, uuid, boolean) to service_role, authenticated;

-- A quote from one part of the position's work, kept only if it is there word for word.
create or replace function public.add_ai_evidence(p_position uuid, p_part integer, p_quote text, p_voice text) returns uuid
  language plpgsql security definer
  set search_path = ''
  as $$
declare w uuid; body text; result uuid;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may add evidence'; end if;
  if p_voice not in ('khalifa', 'quran', 'other') then raise exception 'the voice is his, the Quran''s or another''s'; end if;
  select work_id into w from public.ai_positions where id = p_position;
  if w is null then raise exception 'no such position'; end if;
  body := public.ai_part_body(w, p_part);
  if body is null then raise exception 'no such part of the work'; end if;
  if not public.ai_quote_found(p_quote, body) then raise exception 'the quote is not in that part word for word'; end if;
  insert into public.ai_position_evidence (position_id, part, location, part_hash, quote, voice)
    values (p_position, p_part, public.ai_part_location(w, p_part), encode(sha256(convert_to(body, 'UTF8')), 'hex'),
      btrim(regexp_replace(p_quote, '\s+', ' ', 'g')), p_voice)
    returning id into result;
  perform public.ai_position_touch(p_position, null);
  return result;
end $$;
revoke all on function public.add_ai_evidence(uuid, integer, text, text) from public;
grant execute on function public.add_ai_evidence(uuid, integer, text, text) to service_role, authenticated;

create or replace function public.remove_ai_evidence(p_id uuid) returns void
  language plpgsql security definer
  set search_path = ''
  as $$
declare p uuid;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may remove evidence'; end if;
  delete from public.ai_position_evidence where id = p_id returning position_id into p;
  if p is null then raise exception 'no such evidence'; end if;
  perform public.ai_position_touch(p, null);
end $$;
revoke all on function public.remove_ai_evidence(uuid) from public;
grant execute on function public.remove_ai_evidence(uuid) to service_role, authenticated;

-- An admin approves a position, which needs a quote that still matches the text, or retires it,
-- or returns it to proposed. The revision is the sheet's, so a stale one is refused.
create or replace function public.set_ai_position_state(p_id uuid, p_revision integer, p_state text) returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may approve or retire a position'; end if;
  if p_state not in ('proposed', 'approved', 'retired') then raise exception 'no such state'; end if;
  if p_state = 'approved' and not exists (
    select 1 from public.ai_position_evidence where position_id = p_id and state = 'valid') then
    raise exception 'approval needs a quote that matches the text';
  end if;
  perform public.ai_position_touch(p_id, p_revision);
  update public.ai_positions set state = p_state where id = p_id;
end $$;
revoke all on function public.set_ai_position_state(uuid, integer, text) from public;
grant execute on function public.set_ai_position_state(uuid, integer, text) to service_role, authenticated;

create or replace function public.remove_ai_position(p_id uuid) returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  if not public.has_role('developer') then raise exception 'only a developer may remove a position'; end if;
  delete from public.ai_position_evidence where position_id = p_id;
  delete from public.ai_position_topics where position_id = p_id;
  delete from public.ai_positions where id = p_id;
  if not found then raise exception 'no such position'; end if;
end $$;
revoke all on function public.remove_ai_position(uuid) from public;
grant execute on function public.remove_ai_position(uuid) to service_role, authenticated;

-- A work or a topic removed takes its positions, or its filings, with it.
create or replace function public.remove_library_work(p_work uuid) returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  if not public.has_role('developer') then raise exception 'only a developer may remove a work'; end if;
  delete from public.ai_position_evidence where position_id in (select id from public.ai_positions where work_id = p_work);
  delete from public.ai_position_topics where position_id in (select id from public.ai_positions where work_id = p_work);
  delete from public.ai_positions where work_id = p_work;
  delete from public.library_text_parts where work_id = p_work;
  delete from public.library_resources where work_id = p_work;
  delete from public.library_work_topics where work_id = p_work;
  delete from public.library_work_authors where work_id = p_work;
  update public.ai_documents set library_work_id = null where library_work_id = p_work;
  delete from public.library_works where id = p_work;
  if not found then raise exception 'no such work'; end if;
end $$;

create or replace function public.remove_library_topic(p_id uuid) returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may remove topics'; end if;
  delete from public.ai_position_topics where topic_id = p_id;
  delete from public.library_work_topics where topic_id = p_id;
  delete from public.library_topics where id = p_id;
end $$;

-- The service's search: approved positions with a valid quote, from works readers and SubmissionAI
-- may see, by meaning and by words fused by rank, weighted by shelf as the passages are. Each
-- comes with its valid quotes, so an answer can start from reviewed material and cite its source.
create or replace function public.search_ai_positions(
  query text,
  query_embedding extensions.vector default null,
  match_count integer default 6,
  only_sections text[] default null,
  include_private boolean default false,
  only_work uuid default null
) returns table (
  position_id uuid,
  statement text,
  voice text,
  work_id uuid,
  work_slug text,
  work_title text,
  work_format text,
  work_author text,
  section_slug text,
  score double precision,
  evidence jsonb
)
  language sql stable security definer
  set search_path = 'public', 'extensions'
  set hnsw.ef_search = '100'
  as $$
  with words as (
    select websearch_to_tsquery('english', coalesce(query, '')) as q
  ),
  eligible as (
    select p.id, w.id as work_id, w.slug, w.title, w.format,
      coalesce(sp.slug, s.slug) as section,
      coalesce(s.ai_weight, sp.ai_weight, 1)::double precision as weight
    from public.ai_positions p
    join public.library_works w on w.id = p.work_id
    join public.library_shelves s on s.id = w.shelf_id
    left join public.library_shelves sp on sp.id = s.parent_id
    where p.state = 'approved'
      and w.status = 'published' and w.ai_allowed
      and (w.access = 'public' or (include_private and auth.role() = 'service_role'))
      and (s.ai_enabled and coalesce(sp.ai_enabled, true))
      and (only_sections is null or coalesce(sp.slug, s.slug) = any(only_sections))
      and (only_work is null or w.id = only_work)
      and exists (select 1 from public.ai_position_evidence e where e.position_id = p.id and e.state = 'valid')
  ),
  by_meaning as (
    select v.position_id as id, row_number() over (order by v.embedding <=> query_embedding) as rank
    from public.ai_position_vectors v
    where query_embedding is not null and v.position_id in (select id from eligible)
    order by v.embedding <=> query_embedding
    limit 40
  ),
  by_words as (
    select p.id, row_number() over (order by ts_rank_cd(p.search, w.q) desc) as rank
    from public.ai_positions p
    cross join words w
    where numnode(w.q) > 0 and p.search @@ w.q and p.id in (select id from eligible)
    order by ts_rank_cd(p.search, w.q) desc
    limit 40
  ),
  fused as (
    select coalesce(m.id, k.id) as id,
      coalesce(1.0 / (60 + m.rank), 0) + coalesce(1.0 / (60 + k.rank), 0) as rrf
    from by_meaning m
    full outer join by_words k on k.id = m.id
  )
  select p.id, p.statement, p.voice, e.work_id, e.slug, e.title, e.format,
    public.library_credit_line(e.work_id), e.section,
    (f.rrf * e.weight)::double precision as score,
    (select jsonb_agg(jsonb_build_object('quote', v.quote, 'location', v.location, 'part', v.part, 'voice', v.voice) order by v.part, v.id)
      from public.ai_position_evidence v where v.position_id = p.id and v.state = 'valid') as evidence
  from fused f
  join public.ai_positions p on p.id = f.id
  join eligible e on e.id = p.id
  order by score desc
  limit greatest(1, least(match_count, 30));
$$;
revoke all on function public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid) from public;
grant execute on function public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid) to service_role;
comment on function public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid) is 'Approved positions with a valid quote, by meaning and words fused by rank, narrowed to the Library''s sections, weighted by shelf. The ai service''s alone.';
