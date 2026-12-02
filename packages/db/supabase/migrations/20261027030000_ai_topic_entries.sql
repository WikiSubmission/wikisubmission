-- Topic entries (ai-positions.md, phase 5): what the Library teaches on a topic, written ahead
-- from its approved positions, one entry a topic. Content: logged, never truncated. Written as
-- proposed by `pnpm db ai:write entries` or saved by an admin; served on the topic's page once
-- an admin approves it; retired when the positions it rests on change.

create table public.ai_topic_entries (
  topic_id uuid primary key references public.library_topics (id) on delete cascade,
  entry text not null check (char_length(entry) between 40 and 8000),
  state text not null default 'proposed' check (state in ('proposed', 'approved', 'retired')),
  -- What wrote it: the model, or 'editor' for words an admin wrote.
  model text not null,
  -- How many approved positions it was written from, for the line beneath it.
  positions integer not null default 0 check (positions >= 0),
  revision integer not null default 1,
  written_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.ai_topic_entries is 'What the Library teaches on a topic, written from its approved positions; served once approved.';

alter table public.ai_topic_entries enable row level security;
create policy "Readers see approved entries" on public.ai_topic_entries for select to anon, authenticated
  using (state = 'approved');
create policy "Staff read entries" on public.ai_topic_entries for select to authenticated
  using ((select public.has_role('contributor')));
grant select on public.ai_topic_entries to anon, authenticated, drift_reader;
grant all on public.ai_topic_entries to service_role;

create trigger ai_topic_entries_record_changes after insert or delete or update on public.ai_topic_entries
  for each row execute function public.record_content_change();
create trigger ai_topic_entries_refuse_truncate before truncate on public.ai_topic_entries
  for each statement execute function public.refuse_content_truncate();

-- An admin writes or rewrites an entry's words; an edit returns it to proposed, to be read again.
create or replace function public.save_ai_topic_entry(p_topic uuid, p_entry text, p_model text default 'editor', p_positions integer default 0)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
declare words text := btrim(coalesce(p_entry, ''));
begin
  if not public.has_role('admin') then raise exception 'only an admin writes a topic entry' using errcode = '42501'; end if;
  if char_length(words) < 40 then raise exception 'an entry says more than that' using errcode = '23514'; end if;
  insert into public.ai_topic_entries (topic_id, entry, model, positions)
  values (p_topic, words, coalesce(nullif(btrim(p_model), ''), 'editor'), greatest(coalesce(p_positions, 0), 0))
  on conflict (topic_id) do update set
    entry = excluded.entry, model = excluded.model, positions = excluded.positions,
    state = 'proposed', revision = public.ai_topic_entries.revision + 1,
    written_at = now(), updated_at = now();
end $$;
revoke all on function public.save_ai_topic_entry(uuid, text, text, integer) from public;
grant execute on function public.save_ai_topic_entry(uuid, text, text, integer) to service_role, authenticated;

-- An admin approves an entry for the topic's page, or retires it; the revision guards a stale sheet.
create or replace function public.set_ai_topic_entry_state(p_topic uuid, p_revision integer, p_state text)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may approve or retire an entry' using errcode = '42501'; end if;
  if p_state not in ('proposed', 'approved', 'retired') then raise exception 'no such state' using errcode = '23514'; end if;
  update public.ai_topic_entries set state = p_state, updated_at = now()
  where topic_id = p_topic and revision = p_revision;
  if not found then raise exception 'the entry changed since it was read; read it again' using errcode = '40001'; end if;
end $$;
revoke all on function public.set_ai_topic_entry_state(uuid, integer, text) from public;
grant execute on function public.set_ai_topic_entry_state(uuid, integer, text) to service_role, authenticated;
