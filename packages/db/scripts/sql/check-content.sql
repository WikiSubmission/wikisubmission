-- Fails (raises) when production's content, as the snapshot copies it, breaks a rule the pages
-- rely on. Every figure in the introduction and the appendices says what it shows, so a screen
-- reader and the document search have words where the page has a picture.
do $$
declare
  missing text;
begin
  select string_agg(document || ' block ' || position, ', ' order by document, position)
    into missing
    from public.quran_document_blocks
    where kind = 'figure' and coalesce(btrim(content->>'alt'), '') = '';
  if missing is not null then
    raise exception 'figures without a text alternative: %. Add one with pnpm db prod:run.', missing;
  end if;
  raise notice 'every figure says what it shows';
end
$$;
