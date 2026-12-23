# AI positions

Statements of what the Library's works explicitly teach, each supported by the work's own
words, searched by SubmissionAI beside the raw passages and shown on public topic pages. Update
this file in the same change that makes it stale.

## What it is

SubmissionAI searches raw passages for each answer (`ai.md`, `ai-library.md`). Positions record
a teaching with the evidence for it, so an answer starts from a statement tied to its source
rather than from whichever passages a search happens to find. The layer has four parts:

- **Topics.** The Library's own topics (`library_topics`). A position may belong to several.
- **Positions.** Short statements in plain words of what the evidence establishes. Scripture
  and secondary accounts stay separately identified; they are not all recorded as statements by
  Dr. Khalifa.
- **Evidence.** Each supporting quote points to a Library work, the text part it comes from and
  its typed location, with a hash of the part's text as it was read. Works are edited in place,
  so the hash is how a later edit is noticed. One position can be supported by several quotes.
- **Topic entries.** One short account a topic, written from its approved positions and their
  quotes (`ai_topic_entries`).

The wording for a gap is bounded by the research: "No explicit position found in the reviewed
material," not "He never addressed this."

The layer is content in the database. It does not train model weights, take chat conversations
as truth, or need a service of its own.

## Where it lives

[The Library](submission-library.md) owns works, their shelves, files, text and locations,
topics, import, publication, AI eligibility and the AI preface. This feature adds no second
catalog, topic list or ingestion path.

- `packages/db/supabase/migrations/20261012003000_ai_positions.sql` and the migrations after it:
  positions, evidence, topic filings, entries, and their functions.
- `packages/db/supabase/functions/ai/write/positions.ts` and `entries.ts` beside it: the drafts
  and the entries, as kinds of `pnpm db ai:write`. `compare.ts` answers a set of questions with
  the positions and without them and has a model judge each pair blind.
- `packages/db/supabase/functions/ai/library/positions.ts`: the embedding of approved
  statements and the search an answer makes.
- `packages/db/supabase/functions/ai/tools.ts`: the `search_positions` tool.
- `apps/web/app/dashboard/contributor/library/positions/`: the Positions tool, at
  `/dashboard/contributor/library/positions`, registered in `apps/web/lib/dashboard/tools.ts`.
- `apps/web/app/topics/`: the public topic pages.

## How it works

### Authority and evidence

Authority is an editorial fact about the evidence, inherited from the Library work. It is never
chosen by the extraction model or inferred from a source's search weight.

- Scripture: a verse itself, separate from headings and commentary.
- Primary: Dr. Khalifa's own writing or speech.
- Secondary: another author's explanation, research or account, credited to that author.
- Unresolved: authorship that still needs review and cannot establish his view.

A newsletter masthead does not establish every article's author: a quote in an unsigned article
is the newsletter's, credited to its issue. A secondary author quoting Dr. Khalifa provides a
reported quotation. The translation's footnotes are commentary, not words of the verse.

A quote is kept only if its part of the work holds it word for word, past case, punctuation and
spacing (`ai_quote_found`). OCR or transcript wording is never repaired inside a quote. An edit
to a work's text, or to a Quran document's blocks, checks every quote of the work's positions
again at once (`recheck_ai_evidence`): a quote the text no longer holds is marked invalid and
its position is not served until the text holds it again.

### Writing

`pnpm db ai:write positions --set=<pilot|primary|newsletters|blog>` reads each work's current
text from the Library, part by part, and asks for the statements the text explicitly supports,
each with word-for-word quotes, their part and the voice of each quote (his own, a verse he
cites, another speaker). A quote not found in its part is dropped and counted. The drafts, the
raw answers and a report stay under `.written/positions`, outside git. `--sql` writes the SQL
that loads them, with every quote checked again against production's text, for
`pnpm db prod:run`. `pnpm db ai:write entries` writes an entry for each topic with three or more
approved positions and none yet; `--rewrite` replaces the writer's own entries and never an
editor's. The budget rules are `ai.md`'s (Written ahead).

Contributors also write and correct positions by hand in the Positions tool, with the same
quote check.

### Answering

Every answer searches the approved positions beside the passages (`search_ai_positions`, by the
question's words and, from the vectors the index run keeps, its meaning). The ones found lead
the passages, numbered first, each described as a reviewed position with its work, the words
that establish it and whose words they are, and Claude is told to start from them where they
bear on the question and to cite them by number. A chat may search them again with
`search_positions`. A position's citation resolves to its work at the first quote's place, or
to the appendix it is drawn from.

The search returns approved positions with a valid quote from a listed, AI-allowed work on an
answering shelf, fused by rank and weighted by the work's shelf and its authority: primary and
scripture whole, secondary and unresolved at half. Where no position matches, the answer rests
on the raw passages; a missing position does not mean there is no teaching.

### Review and readers

Positions and entries are published as written, by the writers and by people alike, and stay
published through an edit. An admin holds back or retires one from its sheet
(`set_ai_position_state`, `set_ai_topic_entry_state`), which checks the sheet's revision so a
stale sheet cannot change a different text. Contributors write and correct statements, attach
evidence and file topics. Permissions follow `has_role` and the Library's policies. Prompts,
models and budgets stay under Developer > AI.

The Positions tool opens on proposed statements when any are waiting. Search lists matching
statements newest first. By topic groups the matches without losing the words or review state.
The list can switch topics directly. No topic shows unfiled statements. A statement opens its sheet with the supporting evidence.

A topic's public page (`/topics`, and the Quran page's Explore by topic row) shows every
approved position a reader may see: one from a listed, public work whose quote the text still
holds, statement by statement, the quotes linked to their place in the work, Dr. Khalifa's own
works first and the newsletter's credited to its issue (`quran-reader.md`). The page opens on
the topic's account (`ai.md`), and on its entry where it has no account yet. Proposed and
retired positions are staff's alone. Above the statements the page says once that they are
SubmissionAI's and not the works' own words, and to verify for yourself (17:36).

## What it stores

Content tables, in `CONTENT_TABLES`, logged and never truncated:

- `ai_positions`: the work, the statement, its voice (his own words, a verse he cites, another
  voice), its state (proposed, approved, retired), the model that drafted it or empty for a
  person's, and a revision.
- `ai_position_evidence`: the part of the work (a text part's position, or the block of the
  Quran document the work stands for), where it sits as a reader says it, the quote, its voice,
  a hash of the part as read, and its state (valid, invalid, recheck).
- `ai_position_topics`: the filings under the Library's topics.
- `ai_topic_entries`: one entry a topic, with its state and revision.

Runtime: `ai_position_vectors`, the approved statements embedded for the search, kept current
by the index run.

The functions: `save_ai_position`, `set_ai_position_topic`, `add_ai_evidence`,
`remove_ai_evidence`, `set_ai_position_state` (an admin's; approval needs a valid quote),
`remove_ai_position` (a developer's), `ai_position_counts` (the board), `save_ai_topic_entry`,
`set_ai_topic_entry_state`, and `search_ai_positions` (the service's alone). Removing a work or
a topic takes its positions or filings. `pnpm db check library` runs the whole path.

## What it touches

`submission-library.md`, `ai-library.md`, `ai.md`, `dashboard.md`, `accounts.md`, `search.md`,
`quran-reader.md`, the writing tool and model prices, and the prompt and citation contracts.

## Decisions

- 2026-12-17: At the owner's request, a statement on a topic's Library tab is set on the site as a
  page's lede is, the heading's size at the light weight, in the first ink; the lead's medium read
  as bold. The apps keep the lead at the regular weight, which a phone's column reads better at.
