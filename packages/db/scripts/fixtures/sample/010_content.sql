-- Placeholder text and invented records for a local stack without a content snapshot.
-- Nothing here is a translation, a real community, or an extract from the live database.
set local ws.audit = 'off';

insert into public.quran_chapters (
  chapter_number, verse_count, revelation_order, title_english, title_arabic,
  title_transliterated, title_turkish, title_french, title_german, title_bahasa,
  title_persian, title_tamil, title_swedish, title_russian, title_bengali, title_urdu,
  title_spanish
)
select chapter, case chapter when 1 then 7 when 2 then 286 else 1 end,
  chapter, format('Sample chapter %s', chapter),
  '', '', '', '', '', '', '', '', '', '', '', '', ''
from generate_series(1, 114) as chapters(chapter)
on conflict do nothing;

-- More than 100 matches exercise ranked search across its result limit.
insert into public.quran_verses (
  verse_index, verse_id, chapter_number, verse_number, english, arabic, transliterated,
  arabic_clean, turkish, french, german, bahasa, persian, tamil, swedish, russian,
  bengali, urdu, spanish
)
select row_number() over (order by chapter_number, verse),
  format('%s:%s', chapter_number, verse), chapter_number, verse,
  case
    when chapter_number > 2 then 'Placeholder text for the local chapter page, not a translation.'
    when chapter_number = 1 and verse = 1 then 'Sample text to read about god and mercy.'
    when chapter_number = 1 and verse = 2 then 'Sample text for readers.'
    when verse = 255 then 'Sample text about god, mercy, and mercy again.'
    when verse % 2 = 0 then 'Sample text about the most merciful.'
    else 'Sample text about god and mercy.'
  end,
  '', '', '', 'TANRI', 'Exemple pour l’homme', '', '', '', '', '', '', '', '', ''
from public.quran_chapters c
cross join lateral generate_series(1, c.verse_count) as verses(verse)
where c.title_english = format('Sample chapter %s', c.chapter_number)
on conflict do nothing;

insert into public.quran_words (
  verse_id, word_index, root_word, arabic, english, transliterated, chapter_number, verse_number
) values ('1:1', 1, '', '', 'Sample word', '', 1, 1)
on conflict do nothing;

insert into public.quran_documents (key, appendix_number, title, position, first_page, last_page, source_pdf)
values
  ('introduction', null, 'Sample introduction', 0, 'i', 'i', 'https://example.com/sample.pdf'),
  ('appendix-1', 1, 'Sample appendix 1', 1, '1', '1', 'https://example.com/sample.pdf'),
  ('appendix-8', 8, 'Sample appendix 8', 8, '8', '8', 'https://example.com/sample.pdf')
on conflict do nothing;

insert into public.quran_document_figures (id, width, height, data)
values ('7feffe894e59', 1, 1, decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQSJgAAAG0ARHcak2KAAAAAElFTkSuQmCC', 'base64'
)) on conflict do nothing;

insert into public.quran_document_blocks (document, position, page, kind, content)
values
  ('introduction', 0, 'i', 'paragraph', '{"kind":"paragraph","runs":[{"t":"Sample introduction to read about god."}]}'),
  ('appendix-1', 0, '1', 'figure', '{"kind":"figure","figure":"7feffe894e59","width":1,"alt":"A solid square for testing figure display."}'),
  ('appendix-8', 0, '8', 'paragraph', '{"kind":"paragraph","runs":[{"t":"Sample text for readers searching for intercession."}]}')
on conflict do nothing;

insert into public.ai_sources (id, kind, title, enabled)
values ('sample-book', 'book', 'Sample books', false),
  ('sample-recording', 'recording', 'Sample recordings', false)
on conflict do nothing;

insert into public.graphics_prompts (id, title)
values ('sample-art', 'Sample artwork prompt')
on conflict do nothing;

insert into public.library_shelves (id, slug, title)
values ('0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6a', 'sample-shelf', 'Sample shelf')
on conflict do nothing;

insert into public.library_works (id, slug, shelf_id, source_id, source_key, title, format)
values ('0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b', 'sample-recording',
  '0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6a', 'sample-recording', 'sample', 'Sample recording', 'recording')
on conflict do nothing;

insert into public.communities (id, name, area, published)
values ('sampletown', 'Sample town', 'united_states', true)
on conflict do nothing;
