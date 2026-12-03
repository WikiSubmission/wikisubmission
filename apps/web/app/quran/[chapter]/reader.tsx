import { TRANSLATIONS } from "@ws/quran";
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
  alsoFrom,
  getChapters,
  getFigureOverview,
  getReading,
  getWords,
  toChapterSummaries,
  translationFrom,
} from "../../../lib/quran";
import { readerHref, readerStateFrom } from "../../../lib/reader/href";
import { DEFAULT_MODE, type QuranQuery } from "../../../lib/reader/params";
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
  const also = alsoFrom(query.also, translation);
  const state = readerStateFrom(query, { kind: "chapter", chapter: n });
  // The address's mode, else the default. The mode the reader last chose is the browser's to
  // read (`KeptMode`), so the page stays one page whoever asks for it.
  const mode = state.mode ?? DEFAULT_MODE;
  const tiles = mode === "verses" && state.arabic && state.words;
  const [reading, words, chapters, meta, account] = await Promise.all([
    getReading(n, translation, also),
    // Verses sets them as tiles word by word, or with the Arabic on as its line to glance at.
    tiles || (mode === "verses" && state.arabic) ? getWords(n) : null,
    getChapters(translation),
    suraMeta(n, query),
    // Written in English, so offered to a reader reading in English.
    translation === "english" ? getFigureOverview("sura", String(n)) : null,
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
      {/* An address that names no mode opens in the one the reader last chose, once the page is in. */}
      <KeptMode state={state} chapter={chapter.number} verses={chapter.verses} />
      {/* The sheet's second row holds the modes and the settings; the steps to the neighboring suras sit above the dock. */}
      <SuraRow state={state} mode={mode} chapter={chapter.number} verses={chapter.verses} />
      {/* Bookmark, Overview and Select verses live in the sheet's menu, with Share (sura-menu.tsx). */}
      <SuraMenu chapter={chapter.number} title={chapter.title} account={account} />
      <SuraNav
        state={state}
        chapter={chapter.number}
        verses={chapter.verses}
        chapters={toChapterSummaries(chapters)}
      />
      <div dir={dir} lang={lang}>
        {/* The sura opens on its cover, which names it, as the app's reader does. */}
        {/* One column for the head in every mode, so the name stands in one place as modes change. */}
        <SuraCover chapter={chapter} />
        {/* Reading keeps a page's measure; the rest read at the column. */}
        <Shell width={mode === "reading" ? "reading" : "narrow"} className="pt-md">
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
        </Shell>
      </div>
    </QuranFrame>
  );
}
