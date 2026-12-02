-- A correction to the Quran, its notes or an appendix reaches SubmissionAI on its own. The works
-- that carry this material read it live from its own tables, so a correction is a new revision of
-- the work, which the indexer embeds again; nothing about it asks an editor to check it and allow
-- AI use again, as it did when the trigger also took the work out of AI use.
create or replace function public.library_domain_changed() returns trigger
  language plpgsql security definer
  set search_path to ''
  as $$
declare changed jsonb;
begin
  if current_setting('ws.load', true) = 'local' then return null; end if;
  if tg_op = 'INSERT' then
    select jsonb_agg(to_jsonb(n)) into changed from new_rows n;
  elsif tg_op = 'DELETE' then
    select jsonb_agg(to_jsonb(o)) into changed from old_rows o;
  else
    select jsonb_agg(r) into changed from (
      (select to_jsonb(n) as r from new_rows n except select to_jsonb(o) from old_rows o)
      union
      (select to_jsonb(o) from old_rows o except select to_jsonb(n) from new_rows n)
    ) x;
  end if;
  if changed is null then return null; end if;
  update public.library_works w set revision = revision + 1
  where (tg_table_name in ('quran_verses', 'quran_footnotes', 'quran_chapters') and w.domain_ref->>'kind' = 'chapter'
      and w.domain_ref->>'chapter' in (select r->>'chapter_number' from jsonb_array_elements(changed) r))
    or (tg_table_name = 'quran_document_blocks' and w.domain_ref->>'key' in (select r->>'document' from jsonb_array_elements(changed) r))
    or (tg_table_name = 'quran_documents' and w.domain_ref->>'key' in (select r->>'key' from jsonb_array_elements(changed) r));
  return null;
end
$$;
