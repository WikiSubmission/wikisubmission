-- The Library's statements and its topic entries are published as they are written, whoever
-- writes them, and stay published through an edit: an editor retires one that is brought to
-- their attention rather than approving each first. A new row was proposed and an edited one
-- went back to proposed, which left every topic entry written ahead unseen.

alter table public.ai_positions alter column state set default 'approved';
alter table public.ai_topic_entries alter column state set default 'approved';

-- A changed statement keeps its state; its quotes are checked against the text as before.
create or replace function public.save_ai_position(p_data jsonb, p_id uuid default null, p_revision integer default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare result uuid := p_id; next_statement text; next_voice text;
begin
  if not public.can_contribute('library-positions') then raise exception 'only a contributor may write positions'; end if;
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
      voice = coalesce(next_voice, voice)
      where id = result;
  end if;
  return result;
end $$;

-- A rewritten entry keeps its state.
create or replace function public.save_ai_topic_entry(p_topic uuid, p_entry text, p_model text default 'editor', p_positions integer default 0)
returns void
language plpgsql
security definer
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
    revision = public.ai_topic_entries.revision + 1,
    written_at = now(), updated_at = now();
end $$;
