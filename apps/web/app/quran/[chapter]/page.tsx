import { CHAPTER_COUNT, hasVerse, parseChapter, TRANSLATIONS } from "@ws/quran";
import { Shell } from "@ws/ui";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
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
import { readerStateFrom, suraHref } from "../../../lib/reader/href";
import {
  DEFAULT_MODE,
  isReaderMode,
  MODE_COOKIE,
  OLD_WORDS_MODE,
  quranQuery,
  type RawQuery,
} from "../../../lib/reader/params";
import { quranWork } from "../../../lib/reader/work";
import { QuranFrame } from "../_shell/frame";
import { SuraNav } from "./sura-nav";

type Params = { chapter: string };

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<RawQuery>;
}): Promise<Metadata> {
  const n = parseChapter((await params).chapter);
  // In the language the page reads in, and naming the verse a shared link opens.
  const meta = n ? await suraMeta(n, quranQuery(await searchParams)) : null;
  return meta ? pageMeta(meta) : {};
}

export default async function Reader({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<RawQuery>;
}) {
  const n = parseChapter((await params).chapter);
  if (!n) notFound();
  const raw = await searchParams;
  const query = quranQuery(raw);
  // A verse the sura lacks is no place to land: the address loses it and keeps the rest, so the
  // sura opens at its top under an address that says so.
  if (query.verse !== undefined && !hasVerse(n, query.verse)) {
    const rest = new URLSearchParams();
    for (const [k, v] of Object.entries(raw)) {
      if (k === "verse") continue;
      for (const each of Array.isArray(v) ? v : v === undefined ? [] : [v]) rest.append(k, each);
    }
    const search = rest.toString().replace(/%3A/gi, ":");
    redirect(`/quran/${n}${search ? `?${search}` : ""}`);
  }
  const translation = translationFrom(query.t);
  const also = alsoFrom(query.also, translation);
  const state = readerStateFrom(query, { kind: "chapter", chapter: n });
  // The address's mode, else the one the reader last chose, else the default.
  const jar = await cookies();
  const saved = jar.get(MODE_COOKIE)?.value;
  // A kept choice of the old Words mode is Verses with its words on.
  const oldWords = !state.mode && saved === OLD_WORDS_MODE;
  const mode = state.mode ?? (isReaderMode(saved) ? saved : oldWords ? "verses" : DEFAULT_MODE);
  const tiles = mode === "verses" && state.arabic && (state.words || oldWords);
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
  // The steps above the dock, to the suras either side, in the same mode and languages.
  const previousHref = n > 1 ? suraHref(state, n - 1) : undefined;
  const nextHref = n < CHAPTER_COUNT ? suraHref(state, n + 1) : undefined;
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
      {/* The sheet's second row holds the modes and the settings; the steps to the neighboring suras sit above the dock. */}
      <SuraRow state={state} mode={mode} chapter={chapter.number} verses={chapter.verses} />
      {/* Bookmark, Overview and Select verses live in the sheet's menu, with Share (sura-menu.tsx). */}
      <SuraMenu chapter={chapter.number} title={chapter.title} account={account} />
      <SuraNav
        state={state}
        chapter={chapter.number}
        verses={chapter.verses}
        chapters={toChapterSummaries(chapters)}
        previousHref={previousHref}
        nextHref={nextHref}
      />
      <div dir={dir} lang={lang}>
        {/* The sura opens on its cover, which names it, as the app's reader does. */}
        {/* One column for the head in every mode, so the name stands in one place as modes change. */}
        <SuraCover chapter={chapter} />
        {/* Reading keeps a page's measure; the rest read at the column. */}
        <Shell width={mode === "reading" ? "reading" : "narrow"} className="pt-md">
          {landing ? <ScrollTo target={landing} /> : null}
          <KeepPlace chapter={chapter.number} layout={mode} />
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
