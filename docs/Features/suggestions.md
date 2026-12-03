# Suggestions

The Quran front page's shelves, chosen daily by a worker. Update this file in the same change that
makes it stale.

## What it is

The shelves on the Quran front page: today's verse, the themes, the figures, the questions the
chat offers, and the appendices to begin with. Forty-four cards, one per slot (twenty-four of them
questions), chosen once a day by a worker and checked before they are shown. A theme's or a
prophet's card opens its topic's page, `/quran/topics/<slug>`, and carries the passages its topic
holds; the worker chooses which subjects are shown and words each card's note.

## Where it lives

- `packages/db/supabase/functions/suggest/`: `shelves.ts` (the slots, sections, and
  every word the model is given: `RULES` and `brief`, beside `PROMPT_VERSION`), `suggest.ts` (one run: ask, validate, check, repair, publish), `model.ts`
  (the model calls), `validation.ts` (`validate`, and `stillValid` for a kept card),
  `run.ts` (the cron entry, the one way a run starts), with `suggest_test.ts` and `model_test.ts`.
- `packages/db/supabase/functions/_shared/contract/shelves.ts`: the sections and kinds a card
  takes, which the worker writes and `@ws/quran`'s `Suggestion` reads (as `@ws/db/contract`).
- `packages/db/supabase/functions/_shared/subjects.ts`: `readSubjects`, the themes and figures
  (Library topics whose `kind` is `theme` or `figure`; a figure is a prophet or messenger, and
  sits on the figures shelf) with their passages
  (`library_topic_passages`), which the worker offers and the ai service writes accounts for.
- `packages/db/supabase/migrations/20261011233000_baseline.sql` and the ones after it:
  `quran_suggestions`, `replace_quran_suggestions`, `quran_suggestion_runs`.
- `apps/web/lib/quran/index.ts` `getSuggestions`, `apps/web/content/fallback-suggestions.ts` (the
  static set shown for any shelf the worker has not filled, `withFallback`),
  `apps/web/app/quran/_explore/explore.tsx` (the rows and the Ask row). `getChatOpenings` in
  `apps/web/lib/quran/index.ts` gives the questions to every place that offers them: the Ask row, the
  home page, and the chat's openings in the reader's layout and, outside the reader, through
  `/api/chat-openings` (`apps/web/lib/ai/chat-openings.ts`).

## How it works

- The model proposes a full batch from the brief. `validate` checks shape: every slot filled with
  its section and kind, titles on the shelf and not repeated, references that exist and fit the
  shelf's length, a day's verse with text and at most 40 words (`MAX_VERSE_WORDS`), three distinct appendices, `QUESTIONS` (24) distinct questions,
  each a question (it ends on its question mark) of at most 80 characters. A question too long
  is sent back saying its length, never cut short of its question mark; a title or note too long
  is cut after its last whole word.
- A theme or prophet card names one of the subjects whose topic holds passages, by title; the
  brief lists them, and the card takes its topic's id (`topic_id`) and its passages, in order, as
  its `query`. The passages were read against the subject when they were written
  (`pnpm db ai:write passages`), so the run does not read them back. A shelf with fewer subjects
  than slots fails the run before the model is asked.
- A slot still wrong after the repair round keeps a card from the shelves in its place: its
  own, or, where the new set already uses that title in another slot (Joseph moved from slot 6
  to slot 8), any card of the same shelf whose title the new set does not use. A kept card is
  held to `validate`'s rules as they stand: a title whose topic no longer holds passages, or a
  word the brief now refuses, is not kept, and a kept theme or prophet takes its topic's passages
  as they stand. The reasons land in the run's row
  marked "kept the previous card". Only a slot with nothing left to keep fails the run.
- Publishing is one call to `replace_quran_suggestions(batch, expected)`, service role only, one
  transaction, so the page never sees a partial set. The previous set stays on any failure.
  `pnpm db check suggestions` proves it.
- The run row records `ok`, `written`, `model`, `prompt_version` and the reasons
  when not.
- The web keeps the rows five minutes (`getSuggestions` in `apps/web/lib/quran/index.ts`), so a
  publish shows within five minutes with no call to the site, and falls back to `FALLBACK` when
  there are none. A failed read is not kept.

## What it stores

`quran_suggestions` (runtime data, never in the snapshot), with `topic_id` naming a theme's or a
prophet's topic, and `quran_suggestion_runs`.

## What it touches

The Quran front page. No dashboard page reads `quran_suggestion_runs` today; the cron's log and
the rows themselves are where a run is read. `/health/jobs` reads them through `job_health()`: a
failed night is degraded, and 36 hours without a run that succeeded is an outage. The run writes
the shelves alone; the day's words are the Daily reading's content (`docs/Features/daily-reading.md`).

## Decisions

None yet.
