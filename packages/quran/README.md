# @ws/quran

The Quran domain: typed reads over the database, verse keys, translations, and ranked search.
No UI, no environment, no cache.

## The boundary

This package takes a Supabase client and returns typed data. It never reads `process.env`, never
caches, and never renders. The web app supplies the client and adds caching at its edge in
`apps/web/lib/quran/index.ts`, keying its entries by `QURAN_SHAPE`, which this package changes when a
returned shape does; the same package serves any other caller unchanged. The methods close over
the client, so one can be destructured or passed on its own.

## What is in it

`src/index.ts` is the list of what the package exports, and nothing else leaves it. By module:
`client.ts` is `createQuran(db)`, the reads (search is ranked in the database, then capped; a
document's blocks are read a page at a time past the API's row cap); `keys.ts` holds the book's
counts, parses and formats verse keys and ranges, and reads the footnote mark and a note's head;
`notes.ts` finds the references in a footnote's text; `translations.ts` is the twelve
translations; `documents.ts` shapes the introduction's and appendices' blocks; `words.ts` shapes
the word and root reads. Each has its tests beside it (`pnpm test` in this package);
`client.test.ts` runs the reads against an in-memory stand-in for the client.

A footnote row is stored under one verse, and a note on several verses ("±45:6-7") says which in
its English head. A whole sura shows the note once, under the verse it is stored with. A verse or
a part of a sura read without that verse shows it under the first verse it speaks to that carries
a mark, so the mark on 45:7 read alone has its note.

`docs/Features/quran-reader.md` describes the reader that consumes it.
