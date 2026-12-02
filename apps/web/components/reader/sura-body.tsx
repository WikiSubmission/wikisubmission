import {
  type Chapter,
  FOOTNOTE_MARK,
  type Verse as QuranVerse,
  type VerseWords as QuranVerseWords,
} from "@ws/quran";
import { Basmalah, type BookBlock, BookFlow, Verse } from "@ws/reader";
import { Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { type ReaderState, studyHref } from "../../lib/reader/href";
import { readingShown, verseCopy } from "../../lib/reader/selection";
import { verseView } from "../../lib/reader/verse-view";
import { ReadingActions } from "./reading-actions";
import { VerseActions } from "./verse-actions";
import { type PageWord, type RootGlance, RootsProvider, VerseWords } from "./verse-words";
import { WarmCards } from "./warm-cards";

interface BodyProps {
  state: ReaderState;
  chapter: Chapter;
  /** The numbered verses. */
  verses: QuranVerse[];
  /** The unnumbered Basmalah heading the sura, where it has one. */
  opening: QuranVerse | undefined;
  /** The verse a link landed on, marked live. */
  focused: number | null;
  /** Where a verse's own sheet is opened from; the page's own address unless a sheet says otherwise. */
  link?: (state: ReaderState, chapter: number, verse: number) => string;
}

/**
 * What heads a sura's text in every mode, under its cover (`SuraCover`), which names it: where the
 * sura has one, the Basmalah set apart rather than numbered as a verse of its own, as an epigraph
 * (`Basmalah`). A subtitle stored on the Basmalah (Sura 110's "Last Sura Revealed") stands above
 * it, as a subtitle stands above its verse. The Basmalah's key stays its id, so an old `#2:0` link
 * still lands. Sura 1, whose Basmalah is its first verse, and Sura 9, which has none, open on
 * their first verse.
 */
function SuraHead({
  opening,
  words,
  subtitle = true,
}: {
  opening: QuranVerse | undefined;
  words?: ReactNode;
  /** Whether its subtitle shows: the reader's Subtitles switch, in Verses. */
  subtitle?: boolean;
}) {
  if (!opening) return null;
  return (
    <VStack alignment="center" spacing="xs" padding="md">
      {subtitle && opening.subtitle ? (
        <Text as="h3" font="subhead" color="accent">
          {opening.subtitle}
        </Text>
      ) : null}
      <Basmalah id={opening.key} className="verse-anchor" text={opening.plain} words={words} />
    </VStack>
  );
}

/**
 * The reference: every verse a card in the book's order, the translation, the languages added
 * beneath it, the Arabic when shown, and the footnotes. A card opens the verse's own sheet. Given
 * the sura's words, the Arabic is a line of them, each word glanced at as in Words and opening
 * its root.
 */
export function VersesBody({
  state,
  chapter,
  verses,
  opening,
  focused,
  link = studyHref,
  words,
}: BodyProps & { words?: QuranVerseWords[] | null | undefined }) {
  const page = words ? pageWords(words) : null;
  const line = (v: QuranVerse) => {
    const list = page?.byVerse.get(v.verse);
    return list?.length ? (
      <VerseWords chapter={chapter.number} verse={v.verse} words={list} layout="line" />
    ) : undefined;
  };
  return (
    <RootsProvider roots={page?.roots ?? {}}>
      <WarmCards>
        {/* One gap from verse to verse, whether a verse ends in its card or in a note under it. */}
        <VStack spacing="md">
          <SuraHead opening={opening} subtitle={state.subtitles} />
          {verses.map((v) => (
            <Verse
              key={v.key}
              surface="card"
              number={v.verse}
              {...verseView(v, state)}
              arabicWords={line(v)}
              footnoteMark={FOOTNOTE_MARK}
              actions={
                <VerseActions
                  chapter={v.chapter}
                  verse={v.verse}
                  text={verseCopy(v, state)}
                  href={link(state, chapter.number, v.verse)}
                />
              }
              live={v.verse === focused}
              showArabic={state.arabic}
              showTransliteration={state.translit}
            />
          ))}
        </VStack>
      </WarmCards>
    </RootsProvider>
  );
}

/**
 * The sura as a printed book: the Basmalah under any subtitle of its own, then each
 * section under its subtitle, in the primary language alone, as one scrolling column. In the
 * original Arabic (`original`) the verses run on in the Arabic, right to left, and the
 * translation's subtitles and footnotes, which the Arabic does not carry, are left out. A number opens the verse's sheet;
 * a verse under the pointer is highlighted with its actions floating over it (reading-actions.tsx).
 */
export function ReadingBody({
  state,
  chapter,
  verses,
  opening,
  focused,
  link = studyHref,
}: BodyProps) {
  // The cover above names the sura; the book opens on the Basmalah or the first verse.
  const arabic = state.original;
  const blocks: BookBlock[] = [];
  if (opening?.subtitle && !arabic)
    blocks.push({ kind: "heading", id: `subtitle-${opening.key}`, text: opening.subtitle });
  if (opening)
    blocks.push({
      kind: "opening",
      id: opening.key,
      // The ligature is the Basmalah in Arabic; no line beneath repeats it.
      text: arabic ? "" : opening.plain,
    });
  for (const v of verses) {
    if (v.subtitle && !arabic)
      blocks.push({ kind: "heading", id: `subtitle-${v.key}`, text: v.subtitle });
    blocks.push({
      kind: "verse",
      id: v.key,
      number: v.verse,
      text: arabic ? v.arabic : v.text,
      notes: arabic ? [] : v.footnotes,
      live: v.verse === focused,
      href: link(state, chapter.number, v.verse),
    });
  }
  const label = `Sura ${chapter.number}, ${chapter.title}`;
  return (
    <ReadingActions
      chapter={chapter.number}
      verses={verses.map((v) => ({
        verse: v.verse,
        // Reading shows the primary alone; a copy keeps its subtitle and notes where they are on.
        text: verseCopy(v, readingShown(state)),
        href: link(state, chapter.number, v.verse),
      }))}
    >
      <BookFlow blocks={blocks} footnoteMark={FOOTNOTE_MARK} label={label} arabic={arabic} />
    </ReadingActions>
  );
}

interface PageWords {
  roots: Record<string, RootGlance>;
  byVerse: Map<number, PageWord[]>;
}

/**
 * A sura's words as the page sends them, made once per read and kept beside it. A sheet renders
 * this body again whenever the reader's frame does (a word opened, the address changed), and a
 * word row lays its lines out again for every new list it is handed, measuring every word: the
 * same read must hand every row the same list.
 */
const made = new WeakMap<QuranVerseWords[], PageWords>();
function pageWords(words: QuranVerseWords[]): PageWords {
  const kept = made.get(words);
  if (kept) return kept;
  const roots: Record<string, RootGlance> = {};
  const byVerse = new Map<number, PageWord[]>();
  for (const v of words) {
    byVerse.set(
      v.verse,
      v.words.map((w): PageWord => {
        if (w.root && !roots[w.root]) roots[w.root] = { gist: w.gist };
        return [w.arabic, w.transliterated, w.gloss, w.root];
      }),
    );
  }
  const page = { roots, byVerse };
  made.set(words, page);
  return page;
}

/**
 * Every verse word by word on its card, each word's Arabic over its transliteration and meaning,
 * the translation beneath the words, then the other translations and the verse's transliteration
 * where the reader has them on. The tiles are the verse's Arabic, so its own Arabic line is left
 * out. A word opens its root; the rest of the card opens the verse's sheet, where its
 * footnotes are. The sura's roots travel once, beside the words, for the glance.
 */
export function WordsBody({
  state,
  chapter,
  verses,
  opening,
  focused,
  link = studyHref,
  words,
}: BodyProps & { words: QuranVerseWords[] }) {
  const { roots, byVerse } = pageWords(words);
  const row = (v: QuranVerse, align?: "center") => {
    const list = byVerse.get(v.verse);
    return list?.length ? (
      <VerseWords
        chapter={chapter.number}
        verse={v.verse}
        words={list}
        alignment={align}
        transliteration
      />
    ) : undefined;
  };
  return (
    <RootsProvider roots={roots}>
      <WarmCards>
        <VStack spacing="md">
          <SuraHead
            opening={opening}
            words={opening ? row(opening, "center") : undefined}
            subtitle={state.subtitles}
          />
          {verses.map((v) => (
            <Verse
              key={v.key}
              surface="card"
              number={v.verse}
              verseKey={v.key}
              text={v.plain}
              subtitle={state.subtitles ? v.subtitle : undefined}
              words={row(v)}
              wordCount={byVerse.get(v.verse)?.length}
              alternates={verseView(v).alternates}
              // The tiles are the verse's Arabic; the transliteration keeps its own row when it is on.
              showArabic={false}
              transliteration={v.transliterated}
              showTransliteration={state.translit}
              actions={
                <VerseActions
                  chapter={v.chapter}
                  verse={v.verse}
                  text={verseCopy(v, state)}
                  href={link(state, chapter.number, v.verse)}
                />
              }
              live={v.verse === focused}
            />
          ))}
        </VStack>
      </WarmCards>
    </RootsProvider>
  );
}
