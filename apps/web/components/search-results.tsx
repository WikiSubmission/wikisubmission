"use client";

import { excerpt, FOOTNOTE_MARK, type SearchHit, type SearchResult } from "@ws/quran";
import {
  Highlight,
  MarkedText,
  ResultExcerpt,
  ResultItem,
  ResultList,
  ResultSection,
  Verse,
} from "@ws/reader";
import { List, Row, Text, TextLink, VStack } from "@ws/ui";
import { useContext, useState } from "react";
import { RESULT_ACTIONS } from "../content/search";
import {
  DOCUMENTS,
  documentBlockHref,
  type ReaderState,
  searchHref,
  studyHref,
  suraHref,
  verseHref,
} from "../lib/reader/href";
import { MAX_SEARCH_ROWS } from "../lib/reader/params";
import {
  chosenFootnote,
  chosenPassage,
  chosenSubtitle,
  plainWords,
  verseCopy,
} from "../lib/reader/selection";
import { scopedSearchHref } from "../lib/search/scopes";
import { NoMatches } from "./no-matches";
import { Choosable, ChooseToggle, SelectToggle, useVerseSelection } from "./reader/verse-selection";
import {
  ResultFilterContext,
  ResultFilters,
  type ResultOrder,
  usePinnedFilters,
} from "./result-filters";
import { ResultMenu } from "./search-result-menu";

/** A verse as Copy takes it from a result: its key and its words, no marks. */
const NOTHING_ELSE = { arabic: false, also: [], translit: false, subtitles: false, notes: false };

type Segment = "chapters" | "verses" | "subtitles" | "footnotes" | "documents";
const LABELS: Record<Segment, string> = {
  chapters: "Suras",
  verses: "Verses",
  subtitles: "Subtitles",
  footnotes: "Footnotes",
  documents: DOCUMENTS.documents,
};

const byVerse = (a: SearchHit, b: SearchHit) => a.chapter - b.chapter || a.verse - b.verse;

/** A hit's sura, as its reference beneath it reads. */
const suraOf = (h: SearchHit) => `Sura ${h.chapter}, ${h.chapterTitle}`;

/** The document matches gathered by document, each kept in its reading order. */
function byDocument<T extends { document: string }>(items: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const h of items) groups.set(h.document, [...(groups.get(h.document) ?? []), h]);
  return [...groups.values()];
}

/** What an index query names outright: the verse or verses of a key, or the sura of a number. */
interface DirectHits {
  verses: Array<{
    key: string;
    verse: number;
    text: string;
    arabic?: string | undefined;
    subtitle?: string | undefined;
    footnotes: string[];
  }>;
  chapter: { number: number; title: string; transliterated: string; verses: number } | null;
}

/**
 * Every match of the words in the whole book, a set per kind: suras by name, verses, subtitles,
 * footnotes, and the introduction and appendices, each in the one card every result takes (a
 * verse, a subtitle or a footnote under its key and sura, a document's matches collated under its
 * title), a verse whole, a long note or passage as the sentences around what matched. One set shows at a time, chosen by a row
 * of filters above them, beneath the overview where there is one, with their counts and the order,
 * which names the set, so no title over it repeats the name; under a staged search that row is the
 * search's own, and the choice comes from ResultFilterContext. Each set says when it holds only the closest of more, and offers
 * the rest, up to the database's cap.
 * What comes from the translation is set in its direction and language; the documents are English.
 */
export function SearchResults({
  result,
  state,
  rows,
  dir,
  lang,
  direct,
  surasAbove = false,
  onSite = false,
}: {
  result: SearchResult;
  state: ReaderState;
  /** Rows each segment was asked for; see rowsFrom in lib/reader/params.ts. */
  rows: number;
  /** The primary translation's direction and language, for everything drawn from it. */
  dir: "ltr" | "rtl";
  lang: string;
  direct?: DirectHits | undefined;
  /** The suras the query names are shown above, first of all (StagedSearch), not among these. */
  surasAbove?: boolean;
  /** On the site's results page, where asking for more rows stays; the reader's own without it. */
  onSite?: boolean;
}) {
  const selecting = Boolean(useVerseSelection()?.selecting);
  const shared = useContext(ResultFilterContext);
  // The row of filters, pinned, and where a set chosen from past it lands.
  const { anchor, row, land } = usePinnedFilters();
  const [only, setOnly] = useState<Segment | null>(null);
  const [ownOrder, setOrder] = useState<ResultOrder>("relevance");
  // A new query starts from its first set; the order is a preference and stays.
  const [seenQuery, setSeenQuery] = useState(result.query);
  if (seenQuery !== result.query) {
    setSeenQuery(result.query);
    setOnly(null);
  }
  // Marked and cut around without the quotes that ask the search for a whole word.
  const words = result.query
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/^"+|"+$/g, ""))
    .filter(Boolean);
  const counts: Record<Segment, number> = {
    chapters: surasAbove ? 0 : result.chapters.length,
    verses: result.verses.total,
    subtitles: result.subtitles.total,
    footnotes: result.footnotes.total,
    documents: result.documents.total,
  };
  const directCount = (direct?.verses.length ?? 0) + (direct?.chapter ? 1 : 0);
  const total =
    Object.values(counts).reduce((a, b) => a + b, 0) +
    directCount +
    (surasAbove ? result.chapters.length : 0);
  const present = (Object.keys(LABELS) as Segment[]).filter((s) => counts[s] > 0);
  const chosen = shared
    ? shared.filter
    : only && present.includes(only)
      ? only
      : (present[0] ?? null);
  const order = shared?.order ?? ownOrder;
  // Every set with results is in the page, the chosen one in sight, so each link is there before
  // any script runs and a filter only shows and hides.
  const ordered = (items: SearchHit[]) => (order === "verse" ? [...items].sort(byVerse) : items);
  const at = (h: SearchHit) => verseHref(state, h.chapter, h.verse);
  // The database ranks the whole book and answers the closest rows; a reader may ask for all of
  // them up to its cap, after which narrowing is the only way further.
  const more = (shown: number, all: number) =>
    all > shown ? (
      <Text font="caption" className="pt-sm">
        The closest {shown} of {all}.{" "}
        {rows < MAX_SEARCH_ROWS ? (
          <TextLink
            href={
              onSite
                ? scopedSearchHref(result.query, "scripture", state, {
                    rows: Math.min(all, MAX_SEARCH_ROWS),
                  })
                : searchHref(state, result.query, Math.min(all, MAX_SEARCH_ROWS))
            }
            font="caption"
          >
            Show {all > MAX_SEARCH_ROWS ? `the closest ${MAX_SEARCH_ROWS}` : `all ${all}`}
          </TextLink>
        ) : (
          "Add a word to narrow it."
        )}
      </Text>
    ) : null;
  /* Rows from the translation: a plain list in its direction and language. */
  const fromTranslation = { dir, lang };

  if (total === 0) return <NoMatches query={result.query} state={state} />;

  return (
    // A result opens its verse where it stands in the sura, not the verse's own sheet.
    // Its top is where the row of filters first stands, which a set chosen lands at (`land`).
    <VStack ref={anchor} spacing="lg" className="results-anchor" data-in-context>
      {/* Standing alone (with no AI service), the word search heads its results with its own row
          of filters, as a staged search does. */}
      {shared ? null : (
        <nav
          ref={row}
          aria-label="Show"
          className="results-bar sheet-lead flex items-center gap-xs py-sm"
        >
          <ResultFilters
            options={present.map((s) => ({ id: s, label: LABELS[s], opens: true }))}
            value={chosen ?? ""}
            onChange={(id) => setOnly(id as Segment)}
            order={order}
            onOrder={setOrder}
            onBack={land}
            showOrder={chosen !== null && chosen !== "chapters"}
          />
        </nav>
      )}
      {/* What the query names outright stands first, whatever the filter. */}
      {directCount ? (
        <ResultSection
          id={direct?.chapter ? "results-sura" : "results-verse"}
          title={direct?.chapter ? "Suras" : "Verses"}
          count={directCount}
        >
          {direct?.chapter ? (
            <List>
              <Row
                leading={direct.chapter.number}
                title={direct.chapter.title}
                meta={direct.chapter.transliterated}
                trailing={direct.chapter.verses}
                href={suraHref(state, direct.chapter.number)}
              />
            </List>
          ) : null}
          {direct?.verses.length ? (
            <List variant="plain" {...fromTranslation}>
              {direct.verses.map((v) => (
                <Choosable
                  key={v.key}
                  verseKey={v.key}
                  text={verseCopy({ ...v, plain: v.text }, { ...state, also: [], translit: false })}
                >
                  <div className="py-xs">
                    <Verse
                      verseKey={v.key}
                      number={v.key}
                      margin="key"
                      text={v.text}
                      arabic={v.arabic}
                      subtitle={v.subtitle}
                      footnotes={v.footnotes.map((text, i) => ({ id: i, text }))}
                      footnoteMark={FOOTNOTE_MARK}
                      showArabic={state.arabic}
                      href={verseHref(state, Number(v.key.split(":")[0]), v.verse)}
                    />
                  </div>
                </Choosable>
              ))}
            </List>
          ) : null}
        </ResultSection>
      ) : null}
      {counts.chapters > 0 ? (
        <ResultSection
          hidden={chosen !== "chapters"}
          bare
          id="results-suras"
          title="Suras"
          count={counts.chapters}
        >
          <List>
            {result.chapters.map((c) => (
              <Row
                key={c.number}
                leading={c.number}
                title={c.title}
                meta={c.transliterated}
                trailing={c.verses}
                href={suraHref(state, c.number)}
              />
            ))}
          </List>
        </ResultSection>
      ) : null}
      {counts.verses > 0 ? (
        <ResultSection
          hidden={chosen !== "verses"}
          bare
          id="results-verses"
          title="Verses"
          count={counts.verses}
        >
          <ResultList {...fromTranslation}>
            {ordered(result.verses.items).map((h) => (
              <ResultItem
                key={h.key}
                kind="verse"
                head={h.key}
                detail={suraOf(h)}
                actions={
                  selecting ? (
                    <SelectToggle
                      verseKey={h.key}
                      text={verseCopy({ key: h.key, plain: h.text, footnotes: [] }, NOTHING_ELSE)}
                    />
                  ) : (
                    <ResultMenu
                      title={h.key}
                      verse={{
                        chapter: h.chapter,
                        verse: h.verse,
                        text: verseCopy({ key: h.key, plain: h.text, footnotes: [] }, NOTHING_ELSE),
                        about: studyHref(state, h.chapter, h.verse),
                      }}
                    />
                  )
                }
                href={at(h)}
                label={`${RESULT_ACTIONS.sura}: verse ${h.key}`}
              >
                <ResultExcerpt {...fromTranslation}>
                  <MarkedText text={h.text} highlight={words} footnoteMark={FOOTNOTE_MARK} />
                </ResultExcerpt>
              </ResultItem>
            ))}
          </ResultList>
          {more(result.verses.items.length, counts.verses)}
        </ResultSection>
      ) : null}
      {counts.subtitles > 0 ? (
        <ResultSection
          hidden={chosen !== "subtitles"}
          bare
          id="results-subtitles"
          title="Subtitles"
          count={counts.subtitles}
        >
          <ResultList {...fromTranslation}>
            {/* A verse may begin more than one subtitle, so the key alone is not an identity. */}
            {ordered(result.subtitles.items).map((h) => (
              <ResultItem
                key={`${h.key} ${h.text}`}
                kind="subtitle"
                head={h.key}
                detail={`Subtitle · ${suraOf(h)}`}
                actions={
                  selecting ? (
                    <ChooseToggle
                      item={chosenSubtitle(h.key, plainWords(h.text))}
                      label={`Subtitle at ${h.key}`}
                    />
                  ) : (
                    <ResultMenu
                      title={`Subtitle, ${suraOf(h)}`}
                      words={plainWords(h.text)}
                      href={at(h)}
                      choice={chosenSubtitle(h.key, plainWords(h.text))}
                    />
                  )
                }
                href={at(h)}
                label={`${RESULT_ACTIONS.sura}: the subtitle at ${h.key}`}
              >
                <ResultExcerpt {...fromTranslation}>
                  <Highlight text={h.text} words={words} />
                </ResultExcerpt>
              </ResultItem>
            ))}
          </ResultList>
          {more(result.subtitles.items.length, counts.subtitles)}
        </ResultSection>
      ) : null}
      {counts.footnotes > 0 ? (
        <ResultSection
          hidden={chosen !== "footnotes"}
          bare
          id="results-footnotes"
          title="Footnotes"
          count={counts.footnotes}
        >
          <ResultList {...fromTranslation}>
            {/* One verse may carry several footnotes that all match, so the key alone collides. */}
            {ordered(result.footnotes.items).map((h) => (
              <ResultItem
                key={`${h.key} ${h.text}`}
                kind="footnote"
                head={h.key}
                detail={`Footnote · ${suraOf(h)}`}
                actions={
                  selecting ? (
                    <ChooseToggle
                      item={chosenFootnote(h.key, plainWords(h.text))}
                      label={`Footnote to ${h.key}`}
                    />
                  ) : (
                    <ResultMenu
                      title={`Footnote, ${suraOf(h)}`}
                      words={`*${h.key} ${plainWords(h.text)}`}
                      href={at(h)}
                      choice={chosenFootnote(h.key, plainWords(h.text))}
                    />
                  )
                }
                href={at(h)}
                label={`${RESULT_ACTIONS.sura}: the footnote to ${h.key}`}
              >
                <ResultExcerpt {...fromTranslation}>
                  <Highlight text={excerpt(h.text, words, 6, 32)} words={words} />
                </ResultExcerpt>
              </ResultItem>
            ))}
          </ResultList>
          {more(result.footnotes.items.length, counts.footnotes)}
        </ResultSection>
      ) : null}
      {counts.documents > 0 ? (
        <ResultSection
          hidden={chosen !== "documents"}
          bare
          id="results-documents"
          title={LABELS.documents}
          count={counts.documents}
        >
          <ResultList dir="ltr" lang="en">
            {/* A document's matches are one result, in reading order, each with its link. It is read
                as text on the site, so a page its PDF gave a passage names nothing here. */}
            {byDocument(result.documents.items).map((items) => {
              const first = items[0];
              if (!first) return null;
              const name = first.number ? `Appendix ${first.number}, ${first.title}` : first.title;
              const action = first.number ? RESULT_ACTIONS.appendix : RESULT_ACTIONS.introduction;
              // Chosen as the card shows it: each passage found, in reading order.
              const choice = chosenPassage(
                first.document,
                name,
                items.map((h) => plainWords(h.text)).join("\n\n"),
              );
              return (
                <ResultItem
                  key={first.document}
                  kind="document"
                  head={name}
                  actions={
                    selecting ? (
                      <ChooseToggle item={choice} label={name} />
                    ) : (
                      <ResultMenu
                        title={name}
                        words={plainWords(first.text)}
                        href={documentBlockHref(state, first.number, first.block)}
                        choice={choice}
                      />
                    )
                  }
                  href={documentBlockHref(state, first.number, first.block)}
                  label={`${action}: ${name}`}
                >
                  {items.map((h, i) => (
                    <ResultExcerpt
                      key={h.block}
                      // The card opens the first place; a later one opens on its own words.
                      href={i > 0 ? documentBlockHref(state, h.number, h.block) : undefined}
                      label={`${action}: ${name}`}
                      dir="ltr"
                      lang="en"
                    >
                      <Highlight text={excerpt(h.text, words, 6, 32)} words={words} />
                    </ResultExcerpt>
                  ))}
                </ResultItem>
              );
            })}
          </ResultList>
          {more(result.documents.items.length, counts.documents)}
        </ResultSection>
      ) : null}
    </VStack>
  );
}
