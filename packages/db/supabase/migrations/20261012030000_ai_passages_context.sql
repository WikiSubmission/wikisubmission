-- A passage's context (the sura and the heading a verse sits under, a book's title and author, a
-- post's blog) joins its words for the search: the meaning half always had it, the word half
-- read the body alone, so a verse that says "we sent him to a hundred thousand" under the heading
-- Jonah lost to a paragraph that names him. The body outweighs the context, so a word in the
-- text itself still ranks first. The indexer writes the context; existing rows take it on the
-- next run, without buying a vector again. The column is computed over every passage at once,
-- which parallel workers do in shared memory the production container has little of, so the
-- rebuild runs on one worker.
set local max_parallel_workers_per_gather = 0;
set local max_parallel_maintenance_workers = 0;
alter table public.ai_passages add column context text not null default '';
comment on column public.ai_passages.context is 'What the passage sits under, as the embedding reads it: the sura and heading, the work and author. Searched by words below the body.';
alter table public.ai_passages drop column search;
alter table public.ai_passages add column search tsvector generated always as (
  setweight(to_tsvector('english', body), 'A') || setweight(to_tsvector('english', context), 'B')
) stored;
create index ai_passages_search on public.ai_passages using gin (search);
