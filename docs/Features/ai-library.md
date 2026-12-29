# AI library

What WikiSubmission's own answers are drawn from, and how new material joins it. Update this file in the same change that makes it stale.

## What it is

Every passage the site's AI may draw on, cut to a searchable size and embedded, with a record of
what the indexer did. It is also what the site's search ranks (`search.md`): one index read two
ways. The model is not trained on it. Answers are written by Claude from the passages a search
finds for each question, and every citation is checked against those passages. New material
becomes searchable once its Library work is listed and allowed for AI use: the next index run
cuts its text into passages. Unchanged text keeps its vectors.

| Source | Kind | What a document is | What a passage is |
| --- | --- | --- | --- |
| The Quran | `quran` | A sura | A verse, and its footnote as a passage of its own, both cited by the verse's key; the sura and section heading are the context, and the footnote's context carries its verse |
| Recordings | `recordings` | A video (`media`) | About 180 words of transcript speech, overlapping, with its start time and a quality |
| Submitters Perspective | `newsletters` | An issue (`newsletters`), linked to its page on Masjid Tucson | About 180 words of one page, linked to that page |
| Introduction and appendices | `appendices` | A document in `quran_documents` | About 180 words of its stored text, with its book page, the block it starts on (`block`) and where each of its blocks starts in it (`blocks`, character offsets), so a link lands on the block of a place inside it |
| Added files | `files` | A file in the `library` bucket | About 180 words, with its time (captions) or page (PDF) |
| Books | `books` | A Library book with a kept PDF and author credit | About 180 words of one page, linked to that page of the PDF |
| Quran Talk | `blog` | A post on qurantalkblog.com, read from WordPress.com's public API | About 180 words of the post, linked to it |

Newsletter pages link to Masjid Tucson, which publishes every issue page by page:
`https://www.masjidtucson.org/publications/books/sp/{year}/{mon}/page{n}.html`, the month in
three lowercase letters (`1985/nov/page2.html`).

## Shared Library

[The Library](submission-library.md) owns the works, their text, files, shelves, access and
Contributor management. `catalog-reader.ts` reads its listed works allowed for AI use, as they
stand. Quran material stays in its typed domain tables and is read there. A correction to a
work is a new revision, which the indexer embeds again.

Generated documents carry `library_work_id`, matched by source and key. Unlisted works, works
left out of AI and, for an ordinary reader, staff works are filtered before candidate limits in
both search functions. A chat's optional work UUID applies to its first searches, follow-up
searches and model tool calls.

Developer controls connector indexing and each shelf's switch and weight in answers. Contributor
Library owns titles, authors, shelves, topics, resources, text and publication settings. Book
connector settings are read only during the first `library:prepare --bootstrap`; later
preparation reads book records from the catalog. [AI positions](ai-positions.md) rest on the
same works.

## Where it lives

- `packages/db/supabase/migrations/20261011233000_baseline.sql`: the tables, the summary view,
  and the `library` bucket with its policies. Later migrations redefine the search functions.
- `packages/db/supabase/functions/ai/library/`:
  - `sources.ts`: the readers, one per kind of source, each in `sources/` (the newsletters' is
    `newsletters.ts` beside it), with `kinds.ts` (what each kind is called in the block Claude
    reads and on a citation chip) and `settings.ts` (a source's settings).
  - `text.ts` (windows, captions, timestamps, hashing), `embed.ts` (OpenAI embeddings),
    `indexer.ts` (the run), `run.ts` (the once-and-exit entry) and `admission.ts` (one run at a
    time, admitted by the unique index `ai_runs_one_open`; a start it cannot record is refused).
  - `catalog-reader.ts`: the Library's works as the indexer reads them.
  - `new-works.ts`: the blogs' new posts and the newsletter's new issues, imported at the start
    of each hourly run. `describe.ts`: the line about a work, as that run and
    `ai:write descriptions` both write it.
  - `accounts.ts`: the accounts a full run writes ahead (`ai.md`). `positions.ts`: the reviewed
    positions, embedded and searched (`ai-positions.md`).
  - `import-run.ts`, `catalog-import.ts`: `pnpm db library:prepare`. `upload-run.ts`,
    `media-run.ts`, `sweep-run.ts`: `library:upload`, `library:media`, `library:sweep`.
  - `extract.ts`: the `library-extract` task, a kept file's text read into its work.
  - `sections.ts`: the Library's sections, read from the shelves, as the scopes.
  - `search.ts`: the search call, which answers each passage with its work's preface, and a
    passage as a source. A hit as the `library` task returns it (`LibraryHit`) is in
    `packages/db/supabase/functions/_shared/contract/ai.ts`.
  - `db.ts`: `serviceDb()` (service role) and `publicDb()` (the anon key, for reference reads).
    Each call ends within 15 seconds, or `BATCH_MS` for the indexer and the writers.
- `packages/db/supabase/functions/ai/tools.ts` and
  `packages/db/supabase/functions/ai/wikisubmission.ts`: what Claude may do while it answers,
  and the answer itself.
- The hourly indexer is the ai application's scheduled task `index` (`ai index`, which runs
  `run.ts`).
- `apps/web/app/dashboard/developer/ai/`: the dashboard's AI tab (`dashboard.md`).

## How it works

- **Indexing.** `pnpm db ai:index` locally, the hourly scheduled task in production.
  - Scope: every enabled source, or `--source=<id>` (repeatable). `--force` embeds everything
    again.
  - What is read: every listed, AI-allowed work's text parts from the Library, with the work's
    id and revision as its fingerprint, so a work unchanged since the last run is not read
    again. The Quran's chapters and documents come through their readers. The remote readers (a
    book's PDF, a blog's posts, a recording's captions) serve the imports, with one exception:
    before it indexes, a full run imports the blogs' posts and newsletter issues published since
    the newest the Library holds, each with its description, so a new post is in answers within
    the hour. A post whose description failed is tried again once a day while it is under a week
    old, three a blog a run.
  - Change detection: a document is hashed over everything a run writes for it. An unchanged
    hash is skipped. A changed one has only the passages whose text changed embedded again; a
    passage whose link or score alone changed is rewritten without a vector. A document its
    source no longer has is removed. A row version (`ROW_VERSION` in `indexer.ts`) joins the
    fingerprint, so a column added to the passages is taken by every document without a vector
    bought again. A document's fingerprint, hash and embedding model are written last, so a run
    that dies halfway is finished by the next. Its hash is cleared as the rewrite begins, and both
    searches leave out a document with no hash (`search_ai_library`, `search_library`), so a
    document part written never answers with old passages beside new ones. The search check
    (`packages/db/scripts/sql/check-search.sql`) holds both searches to it.
  - After the sources, the run embeds the approved positions whose statement is new or changed,
    and a full run writes the accounts still missing.
  - Records and failures: every run is a row in `ai_runs`, begun as it starts and finished as
    it ends. A run that begins while one is going exits at once, and a run the host killed is
    marked interrupted by the next. A document that fails is recorded and skipped; the run's
    `documents_failed` counts those apart from a source that stopped. A source that cannot be
    walked, or whose settings are refused, removes nothing. Each remote request has a deadline
    (15 seconds for a check, 30 for a page of posts, 5 minutes for a PDF), and the run has one
    (`AI_INDEX_MINUTES`, 50, kept under the schedule's hour): past it no document is started,
    and what is not reached is recorded as not reached.
- **Embeddings.** OpenAI's `text-embedding-3-small`, shortened to 768 dimensions. The model's
  name is kept on every passage and document, so a change of model re-embeds on the next run.
  Changing the size is a migration for the column.
- **Search.** `search_ai_library(query, query_embedding, match_count, only_sources,
  include_private, only_work, only_sections)` blends the nearest passages by meaning with the
  best by words (full text), fused by rank and multiplied by the weight of its work's shelf (its
  own, else its section's, else 1) and the passage's quality, at most two passages per document.
  - A passage counts only while its connector is on and its shelf and section are in answers.
  - The word half finds passages holding every word of `query` in the body or, weighted below
    it, in the passage's context (`ai_passages.context`: the sura and heading a verse sits
    under, a work's title and author, a post's blog), so a verse under the heading Jonah is
    found by his name. A caller asking a question built around a subject passes the subject's
    own words (`words` in `searchLibrary`) for it, and the question for the embedding.
  - The meaning half scans the HNSW index iteratively (`hnsw.iterative_scan = strict_order`,
    `ef_search` 100), so passages its filters drop do not leave it short of its 60 nearest.
    Which documents may answer is decided once a search (`allowed`); where they hold 5,000
    passages or fewer they are measured whole instead.
  - Without an embedding it is a word search, so search survives the embedding API being down.
  - Private sources are searched only for the service role, and an answer asks for them only in
    a Contributor or higher caller's chat: an anonymous reader, an overview and a stored account
    are answered from the public works alone.
  - The reader's search is a second reading of the same passages, `search_library`, reached
    through the `search` task (`search.md`). `pnpm db check search` holds both to their rules.
- **Answers.** The overview and the chat are answered from the library (`ai.md`).
  - Retrieval: the question is searched, together with the last question asked in a chat (its
    first 1,500 characters), so a follow-up keeps its subject. In a chat Claude may then search
    again in its own words (`search_library`), search the positions (`search_positions`) or read
    a run of verses with their headings and footnotes (`read_verses`), up to two rounds with
    Fast on, six with it off and four for an account. A passage a later search finds is numbered
    on from the first ones. The question is embedded once, for its passages and its positions
    alike, and the remembered vectors (the last thousand queries) hold an embedding still on its
    way, so two searches of one text at once share one call.
  - Prompt: Claude reasons from the library to an answer rather than quoting it, and marks an
    inference as its own. General knowledge is allowed and used plainly; scripture and Dr.
    Khalifa's words come only from what it was shown. It keeps scripture, his words and its own
    reasoning distinct, never tells the reader about "passages", says it does not know only
    after looking, and lets the evidence carry a point rather than his name. The defaults are in
    `packages/db/supabase/functions/_shared/contract/prompts.ts`; the rule for AI text is in
    `docs/Rules/voice.md`.
  - Passages reach Claude in `<passage>` blocks with their angle brackets escaped, so a
    "</passage>" in a blog post cannot end its block and pass what follows off as the reader's.
    A work's preface, written by an editor, heads its block.
  - Citations: a numbered citation of a passage it was not given is dropped. A verse key is kept
    only if the verse exists, alone, in a list like (4:29, 17:33), or in square brackets
    ([2:255]). What remains becomes the answer's sources and footnotes: verse, appendix and
    introduction chips, and excerpts that open a recording at its minute, one for each place
    cited. A chip names its work by title and author and its place one way ("Page 2"). A work
    named in the words before its citation becomes a link to its Library page, for a public
    work. An em or en dash the model writes becomes a comma.
  - Thinking: a chat thinks first (adaptive thinking at low effort with Fast on, high with it
    off, medium for an account) and caches each round for the next. An overview answers at once,
    without tools or thinking.
  - Time: a fast chat or an overview may take two minutes in all, a deeper chat or an account
    four. A chat's and an account's rounds stream, so a request is given up only after a minute
    without a word from Claude; an overview's one request has a minute. A busy Claude (429, 529
    or a server error) is asked once more, after the `retry-after` it gives, up to 20 seconds,
    or a second and a half.
  - Cost: `answerFromLibrary` sums the tokens of every request an answer made and hands them,
    with the model and the number of requests, to an `onUsage` callback (`ai.md`, The service
    ceiling).
  - Models: Haiku 5.5 for overviews and for chat with Fast on, Sonnet 5.5 with Fast off;
    `AI_FAST_MODEL`, `AI_MODEL` and `AI_DEEP_MODEL` override them (`ai/models.ts`, which holds
    every model id and price). An overview sends thinking disabled, since Haiku 5.5 thinks by
    default and would spend an overview's 700 tokens on it. A request to Sonnet 5.5 or an Opus 5
    asks for Anthropic's server-side fallback (`fallbacks: "default"`), which answers a
    classifier's decline on another model within the same request; Haiku 5.5 has none. A tool
    call the declining model made before the switch is left out of the turn sent back.
- **Adding files and books.** A work is added under Contributor Library with Add work: its shelf,
  title, kind, credit and date, and a file of a kept type (`LIBRARY_MEDIA`) of up to 100 MB,
  whose text is read into it without a model call. Listing and AI use are separate switches. A
  file is kept once under its hash, however often it is added.
- **Imports.** `pnpm db library:prepare` reads the sources into one SQL file of works, a report
  and kept PDF copies in the ignored `.written` directory; `library:upload` uploads the copies
  without replacing files, and `prod:run` applies the SQL.
  A repeat import leaves unchanged works as they are; a work no longer found is marked for
  attention and keeps its text.
- **Improving answers.** What an admin can change on the dashboard's SubmissionAI tool:
  - A shelf is in answers or not (`library_shelves.ai_enabled`; a section's switch covers its
    series) and has a weight (`ai_weight`: Less 0.5, Even 1, More 1.5, Much more 2 or Most 3; a
    series without one counts as its section does), through `set_library_shelf_ai`.
  - A connector's switch (`ai_sources.enabled`) stops it reading anything new and takes its
    passages out of answers until it is on again.
  - A document's switch (`ai_documents.enabled`) turns a single document off, such as a garbled
    transcript, without losing its source. The indexer never changes that flag.

## What it stores

- Tables:
  - `ai_sources`: content, a row a source. Edited in production, logged in `content_changes`,
    and copied down by `pnpm db sync` (`CONTENT_TABLES` in `packages/db/scripts/lib.sh`).
  - `ai_documents`, `ai_passages`: runtime data, each copy indexing its own. Vectors in
    `extensions.vector(768)`, an HNSW index, a generated `tsvector`, and each passage's
    `quality` (0 to 1, set by the indexer).
  - `ai_runs`: runtime data.
- View: `ai_source_summary`, which reads as the viewer.
- Access: developers read everything; admins change sources and documents. The indexer writes
  with the service role. A source that has documents cannot be deleted: turn it off, or remove
  its documents first.
- Storage: the private `library` bucket. Contributors read and add files; anonymous readers
  download only resources of listed, public works. No browser role can replace or remove files.
- Variables: `OPENAI_API_KEY`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the indexer;
  the service's are in `ai.md`.

## What it touches

The reference tables it reads (`quran_*`, including the stored introduction and appendices,
`media`, `newsletters`), the ai function, the search page, the chat, the dashboard. OpenAI for embeddings and
Anthropic for answers, outside this repository.

## Decisions

- 2026-12-29: The assistant's search leaves out a document with no hash again
  (`packages/db/supabase/migrations/20261229190000_ai_search_whole_documents_again.sql`). The
  condition was added on 2026-12-14 and went three days later, when `search_ai_library` was
  written out whole from the text before it, so a chat could read a document a run had left
  part written. The search check now holds both searches to it with a document of its own,
  which would have caught the loss.
