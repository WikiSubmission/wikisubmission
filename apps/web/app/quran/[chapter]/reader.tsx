import { TRANSLATIONS } from "@ws/quran";
import { FootSteps } from "@ws/reader";
import { Shell } from "@ws/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SuraVisit } from "../../../components/history/visits";
import { SuraCover } from "../../../components/reader/cover-heads";
import { KeepPlace } from "../../../components/reader/hold-place";
import { ScrollTo } from "../../../components/reader/scroll-to";
import { ReadingBody, VersesBody, WordsBody } from "../../../components/reader/sura-body";
import { SuraMenu } from "../../../components/reader/sura-menu";
import { SuraRow } from "../../../components/reader/sura-row";
import { JsonLd } from "../../../lib/meta/json-ld";
import { pageMeta } from "../../../lib/meta/page-meta";
import { suraMeta } from "../../../lib/meta/scripture";
import {
  getChapters,
  getReading,
  getWords,
  toChapterSummaries,
  translationFrom,
} from "../../../lib/quran";
import { bookEdition } from "../../../lib/reader/edition";
import { readerHref, readerStateFrom, suraHref } from "../../../lib/reader/href";
import {
  DEFAULT_MODE,
  type QuranQuery,
  readsPaired,
  translationsBeside,
} from "../../../lib/reader/params";
import { quranWork } from "../../../lib/reader/work";
import { QuranFrame } from "../_shell/frame";
import { KeptMode } from "./kept-mode";
import { SuraNav } from "./sura-nav";

/** A sura's metadata, in the language the page reads in, naming the verse a shared link opens. */
export async function readerMetadata(n: number | null, query: QuranQuery): Promise<Metadata> {
  const meta = n ? await suraMeta(n, query) : null;
  return meta ? pageMeta(meta) : {};
}

/**
 * A sura in the reader, as its address asks: the bare page, each kept form (`~/[key]`) and the
 * live one (`~live`) render it, and only the live one reads the request. A verse the sura lacks
 * never arrives here: the proxy sends the address on without it.
 */
export async function Reader({ n, query }: { n: number; query: QuranQuery }) {
  const translation = translationFrom(query.t);
  const state = readerStateFrom(query, { kind: "chapter", chapter: n });
  // The query's mode, else the default. The mode the reader last chose is never read here: the
  // proxy writes it into the query of an address that names none, so each form of the page stays
  // one page whoever asks for it.
  const mode = state.mode ?? DEFAULT_MODE;
  // The translations read with the primary: Verses' with each verse, Reading's beside each paragraph.
  const also = translationsBeside(state, mode);
  // Reading with texts beside it takes a page's whole width, for two columns to face.
  const paired = mode === "reading" && readsPaired(state);
  const tiles = mode === "verses" && state.arabic && state.words;
  const [reading, words, chapters, meta] = await Promise.all([
    getReading(n, translation, also),
    // Verses sets them as tiles word by word, or with the Arabic on as its line to glance at.
    tiles || (mode === "verses" && state.arabic) ? getWords(n) : null,
    getChapters(translation),
    suraMeta(n, query),
  ]);
  if (!reading) notFound();
  const { chapter } = reading;
  // Verse 0 is the Basmalah heading the sura, which the book sets apart rather than numbers.
  const opening = reading.verses.find((v) => v.verse === 0);
  const verses = reading.verses.filter((v) => v.verse > 0);
  // The verse the link pointed at: scrolled to on arrival and marked live.
  const focus = query.verse ?? null;
  const focused = focus !== null && verses.some((v) => v.verse === focus) ? focus : null;
  const body = {
    state,
    chapter,
    verses,
    opening,
    focused,
  };
  const landing = focused !== null ? quranWork.anchor(chapter.number, focused) : null;
  const summaries = toChapterSummaries(chapters);
  // The suras either side, for the steps at the foot, as the app's reader ends a sura.
  const step = (k: number) => {
    const c = summaries.find((s) => s.number === k);
    return c ? { href: suraHref(state, k), over: `Sura ${k}`, name: c.title } : null;
  };
  const dir = TRANSLATIONS[translation].dir;
  const lang = TRANSLATIONS[translation].lang;

  return (
    <QuranFrame
      state={state}
      place={{
        kind: "chapter",
        chapter: chapter.number,
        title: chapter.title,
        transliterated: chapter.transliterated,
        verses: chapter.verses,
        mode,
      }}
    >
      {meta ? <JsonLd page={meta} /> : null}
      {/* Kept in the reader's history, and the verse a link landed on with it (docs/Features/history.md). */}
      <SuraVisit chapter={chapter.number} verses={chapter.verses} landed={focused} />
      {/* An address that names no mode opens in the one the reader last chose; this checks it did. */}
      <KeptMode state={state} chapter={chapter.number} verses={chapter.verses} />
      {/* The sheet's second row holds the modes and the settings; the steps to the neighboring suras stand at the sura's foot. */}
      <SuraRow state={state} mode={mode} chapter={chapter.number} verses={chapter.verses} />
      {/* Bookmark, Ask, Book and Select verses live in the sheet's menu, with Share (sura-menu.tsx). */}
      <SuraMenu
        chapter={chapter.number}
        title={chapter.title}
        book={bookEdition(state, mode === "reading")}
      />
      <SuraNav
        state={state}
        chapter={chapter.number}
        verses={chapter.verses}
        chapters={summaries}
      />
      <div dir={dir} lang={lang}>
        {/* The sura opens on its cover, which names it, as the app's reader does. */}
        {/* One column for the head in every mode, so the name stands in one place as modes change. */}
        <SuraCover chapter={chapter} />
        {/* Reading keeps a page's measure, or two of them facing; the rest read at the column. */}
        <Shell
          width={mode === "reading" ? (paired ? "wide" : "reading") : "narrow"}
          className="pt-md"
        >
          {landing ? <ScrollTo target={landing} /> : null}
          <KeepPlace
            chapter={chapter.number}
            verses={chapter.verses}
            layout={`${mode} ${readerHref(state)}`}
          />
          <article className="flex flex-col pb-lg">
            {mode === "reading" ? (
              <ReadingBody {...body} />
            ) : tiles && words ? (
              <WordsBody {...body} words={words} />
            ) : (
              <VersesBody {...body} words={words} />
            )}
          </article>
          <FootSteps
            label="Suras"
            previous={step(chapter.number - 1)}
            next={step(chapter.number + 1)}
          />
        </Shell>
      </div>
    </QuranFrame>
  );
}
