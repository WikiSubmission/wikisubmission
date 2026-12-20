"use client";

import {
  type AiSource,
  MATCH_CLOSE,
  MATCH_OPEN,
  type SearchHit,
  type SearchPlace,
} from "@ws/db/contract";
import { Marked, ResultExcerpt, ResultItem, ResultList } from "@ws/reader";
import { RecordingGlyph } from "@ws/ui";
import type { ReactNode } from "react";
import { playAt, RESULT_ACTIONS } from "../content/search";
import {
  appendixHref,
  documentBlockHref,
  introductionHref,
  type ReaderState,
  studyHref,
  verseHref,
} from "../lib/reader/href";
import {
  type ChosenItem,
  chosenFootnote,
  chosenPassage,
  plainWords,
  verseCopy,
} from "../lib/reader/selection";
import { matchWindow, versePreview } from "../lib/search/results";
import { ChooseToggle, SelectToggle, useVerseSelection } from "./reader/verse-selection";
import { ResultMenu } from "./search-result-menu";

/*
 * A search hit as its card: one source found, set as that source is where it lives, each place
 * beneath its title; the card opens its first place, and a later place opens on its words. The staged search (`search-hits.tsx`) lays these out.
 */

const marked = (text: string) => <Marked text={text} open={MATCH_OPEN} close={MATCH_CLOSE} />;

/** Where a place opens: a verse in its sura, a document at the block found, an excerpt's own page. */
function linkOf(at: AiSource, state: ReaderState): { href: string; external: boolean } | null {
  switch (at.kind) {
    case "verse":
      return { href: verseHref(state, at.chapter, at.verse), external: false };
    case "appendix":
      return {
        href:
          at.block === undefined
            ? appendixHref(state, at.number)
            : documentBlockHref(state, at.number, at.block),
        external: false,
      };
    case "introduction":
      return {
        href:
          at.block === undefined ? introductionHref(state) : documentBlockHref(state, 0, at.block),
        external: false,
      };
    case "excerpt":
      return at.url ? { href: at.url, external: true } : null;
  }
}

/** A verse as Copy takes it from a result: its key and its words, no marks. */
const NOTHING_ELSE = { arabic: false, also: [], translit: false, subtitles: false, notes: false };

/**
 * A result's menu for any source but a verse: Open where its first place opens, Copy of its title
 * and words, Share where that is on the site.
 */
function sourceMenu(hit: SearchHit, place: SearchPlace, state: ReaderState, choice: ChosenItem) {
  const link = linkOf(place.at, state);
  return (
    <ResultMenu
      title={hit.title}
      words={plainWords(matchWindow(place.text))}
      href={link?.href}
      external={link?.external ?? false}
      choice={choice}
    />
  );
}

/**
 * What choosing a result takes: a footnote where it stands in the book, any other source under
 * its title with its first place's words whole.
 */
function choiceOf(hit: SearchHit, place: SearchPlace): ChosenItem {
  const at = place.at;
  if (at.kind === "verse") {
    const shown = versePreview(place.text);
    return chosenFootnote(
      `${at.chapter}:${at.verse}`,
      plainWords(shown.text.replace(OPENING_KEY, "")),
    );
  }
  return chosenPassage(`${hit.source} ${hit.title} ${place.id}`, hit.title, plainWords(place.text));
}

/** A footnote's own opening key ("2:238 All five..."), which the result says once, starred. */
const OPENING_KEY = /^\*?\d{1,3}:\d{1,3}(-\d{1,3})?\s*/;

/**
 * One place a result found: the words (the place's own, or what is given in their stead) and where
 * it is. The card opens its first place; a later place with a link of its own (`linked`) opens on
 * its words. A screen reader hears the source and the place, since the action alone names neither.
 */
function Excerpt({
  place,
  state,
  title,
  action,
  reference,
  linked = false,
  children,
}: {
  place: SearchPlace;
  state: ReaderState;
  /** The source, for the link's name. */
  title: string;
  action: string;
  reference?: string | undefined;
  /** Opens on its own words: a later place that goes somewhere the card's first does not. */
  linked?: boolean;
  /** In place of the place's own text. */
  children?: ReactNode;
}) {
  const link = linked ? linkOf(place.at, state) : null;
  return (
    <ResultExcerpt
      href={link?.href}
      external={link?.external ?? false}
      label={`${action}: ${title}${place.locator ? `, ${place.locator}` : ""}`}
      reference={reference}
    >
      {children ?? marked(matchWindow(place.text))}
    </ResultExcerpt>
  );
}

/** The card's own link: its first place, named for where it goes and the source. */
function cardLink(place: SearchPlace, state: ReaderState, title: string, action: string) {
  const link = linkOf(place.at, state);
  return link
    ? {
        href: link.href,
        external: link.external,
        label: `${action}: ${title}${place.locator ? `, ${place.locator}` : ""}`,
      }
    : {};
}

/**
 * One source found, as one result in the one card every kind takes (`ResultItem`), each of its
 * places beneath its title with its own link: a verse under its key and sura, or its footnote,
 * when that is what matched, which says so, since the two have different authors though the index
 * keeps them together; the introduction or an appendix under its title; a recording under its
 * name, each passage played from its minute; a newsletter under its masthead and issue, a book
 * under its title and author, each with its page; a blog post under its headline and blog. The kind is read from what was found, so
 * another blog or book needs nothing here.
 */
function Hit({ hit, state }: { hit: SearchHit; state: ReaderState }) {
  const selecting = Boolean(useVerseSelection()?.selecting);
  const first = hit.places[0];
  if (!first) return null;
  const at = first.at;
  const choice = choiceOf(hit, first);
  const menu = selecting ? (
    <ChooseToggle item={choice} label={hit.title} />
  ) : (
    sourceMenu(hit, first, state, choice)
  );
  if (at.kind === "verse") {
    const shown = versePreview(first.text);
    const key = `${at.chapter}:${at.verse}`;
    // The service says when the passage is the footnote; older windows say so in their text.
    return at.note || shown.note ? (
      <ResultItem
        kind="footnote"
        head={first.locator}
        detail={`Footnote · ${hit.title}`}
        actions={menu}
        {...cardLink(first, state, `Footnote, ${hit.title}`, RESULT_ACTIONS.sura)}
      >
        <Excerpt
          place={first}
          state={state}
          title={`Footnote, ${hit.title}`}
          action={RESULT_ACTIONS.sura}
        >
          {marked(matchWindow(shown.text.replace(OPENING_KEY, "")))}
        </Excerpt>
      </ResultItem>
    ) : (
      <ResultItem
        kind="verse"
        head={first.locator}
        detail={hit.title}
        actions={
          selecting ? (
            <SelectToggle
              verseKey={key}
              text={verseCopy({ key, plain: shown.text, footnotes: [] }, NOTHING_ELSE)}
            />
          ) : (
            <ResultMenu
              title={key}
              verse={{
                chapter: at.chapter,
                verse: at.verse,
                text: verseCopy({ key, plain: shown.text, footnotes: [] }, NOTHING_ELSE),
                about: studyHref(state, at.chapter, at.verse),
              }}
            />
          )
        }
        {...cardLink(first, state, hit.title, RESULT_ACTIONS.sura)}
      >
        <Excerpt place={first} state={state} title={hit.title} action={RESULT_ACTIONS.sura}>
          {marked(shown.text)}
        </Excerpt>
      </ResultItem>
    );
  }
  // The card opens its first place; a later place opens on its words where it goes elsewhere.
  const elsewhere = (i: number) => {
    const p = hit.places[i];
    return i > 0 && !!p && linkOf(p.at, state)?.href !== linkOf(first.at, state)?.href;
  };
  // Each place with its page beside it. The introduction and the appendices are read as text
  // here, so a page their PDF gave the passage is left off (`paged` false).
  const places = (action: string, paged = true) =>
    hit.places.map((p, i) => (
      <Excerpt
        key={p.id}
        place={p}
        state={state}
        title={hit.title}
        action={action}
        reference={(paged && p.locator) || undefined}
        linked={elsewhere(i)}
      />
    ));
  if (at.kind === "appendix" || at.kind === "introduction")
    return (
      <ResultItem
        kind="document"
        actions={menu}
        head={hit.title}
        {...cardLink(
          first,
          state,
          hit.title,
          at.kind === "appendix" ? RESULT_ACTIONS.appendix : RESULT_ACTIONS.introduction,
        )}
      >
        {places(
          at.kind === "appendix" ? RESULT_ACTIONS.appendix : RESULT_ACTIONS.introduction,
          false,
        )}
      </ResultItem>
    );
  if (at.from === "recording")
    return (
      <ResultItem
        kind="recording"
        actions={menu}
        head={hit.title}
        glyph={<RecordingGlyph />}
        {...cardLink(
          first,
          state,
          hit.title,
          first.locator ? playAt(first.locator) : RESULT_ACTIONS.recording,
        )}
      >
        {hit.places.map((p, i) => (
          <Excerpt
            key={p.id}
            place={p}
            state={state}
            title={hit.title}
            action={p.locator ? playAt(p.locator) : RESULT_ACTIONS.recording}
            linked={elsewhere(i)}
          />
        ))}
      </ResultItem>
    );
  if (at.from === "newsletter")
    return (
      <ResultItem
        kind="issue"
        actions={menu}
        head={hit.title}
        {...cardLink(first, state, hit.title, RESULT_ACTIONS.newsletter)}
      >
        {places(RESULT_ACTIONS.newsletter)}
      </ResultItem>
    );
  if (at.from === "book")
    return (
      <ResultItem
        kind="book"
        actions={menu}
        head={hit.title}
        detail={hit.credit ? `By ${hit.credit}` : undefined}
        {...cardLink(first, state, hit.title, RESULT_ACTIONS.book)}
      >
        {places(RESULT_ACTIONS.book)}
      </ResultItem>
    );
  return (
    <ResultItem
      kind="post"
      actions={menu}
      head={hit.title}
      detail={hit.credit}
      {...cardLink(first, state, hit.title, RESULT_ACTIONS.article)}
    >
      {places(RESULT_ACTIONS.article)}
    </ResultItem>
  );
}

/** A list of results, each its source's card. */
export function Hits({ hits, state }: { hits: SearchHit[]; state: ReaderState }) {
  return (
    <ResultList>
      {hits.map((h) => (
        <Hit key={`${h.source} ${h.title} ${h.places[0]?.id ?? ""}`} hit={h} state={state} />
      ))}
    </ResultList>
  );
}
