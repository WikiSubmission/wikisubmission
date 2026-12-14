"use client";

import { TRANSLATIONS } from "@ws/quran";
import { PageSheetProgress } from "@ws/reader";
import { Shell } from "@ws/ui";
import { useRef, useState } from "react";
import { browserQuran } from "../../lib/quran/browser";
import { bookEdition } from "../../lib/reader/edition";
import { type ReaderState, readerHref, verseHref } from "../../lib/reader/href";
import {
  DEFAULT_MODE,
  type ReaderMode,
  readsPaired,
  savedMode,
  translationsBeside,
} from "../../lib/reader/params";
import { quranWork } from "../../lib/reader/work";
import { useAsync } from "../../lib/use-async";
import { SuraVisit } from "../history/visits";
import { SuraCover } from "../reader/cover-heads";
import { KeepPlace } from "../reader/hold-place";
import { ScrollTo } from "../reader/scroll-to";
import { ReadingBody, VersesBody, WordsBody } from "../reader/sura-body";
import { SuraListen } from "../reader/sura-listen";
import { SuraMenu } from "../reader/sura-menu";
import { SuraRow } from "../reader/sura-row";
import { useVerseInView } from "../reader/verse-in-view";
import { StudyFailed } from "./study-section";

/**
 * A sura as a sheet over what is open, from "Read in Sura" on a verse's sheet or a search result:
 * laid out in the mode the reader uses (the address's, else the one last chosen, else the
 * default), in the primary language, landing on the verse and marking it live, so the sheet
 * beneath stays to return to. A number opens that verse's sheet. Its toolbar carries what the
 * sura's page does: play from the verse in view, and the menu's Bookmark, Ask and Select
 * verses. Read in the browser.
 */
export function SuraStudy({
  chapter,
  verse,
  state,
}: {
  chapter: number;
  verse?: number | undefined;
  state: ReaderState;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The mode the address names, else the one kept; the sheet's own switch overrides both.
  const [chosen, choose] = useState<ReaderMode>();
  const mode = chosen ?? state.mode ?? savedMode() ?? DEFAULT_MODE;
  // A failed read is forgotten by the cache; asking again under a new key reads afresh.
  const [attempt, setAttempt] = useState(0);
  // The translations read with the primary: Verses' with each verse, Reading's beside each paragraph.
  const also = translationsBeside(state, mode);
  const paired = mode === "reading" && readsPaired(state);
  const read = useAsync(
    `sura:${chapter}:${state.primary}:${also.join(",")}:${attempt}`,
    async () => {
      const reading = await browserQuran().reading(chapter, state.primary, also);
      if (!reading) throw new Error(`no sura ${chapter}`);
      return reading;
    },
  );
  // The words are asked for only in Verses, word by word or with the Arabic on, and apart from
  // the verses, so Reading never waits on them and a failed read of them falls back to the cards.
  // The Arabic alone does not wait on them: it is plain text until they come.
  const tiles = mode === "verses" && state.arabic && state.words;
  const glanced = tiles || (mode === "verses" && state.arabic);
  const words = useAsync(glanced ? `sura-words:${chapter}` : null, () =>
    browserQuran().words(chapter),
  );
  const count = read.state === "done" ? read.value.chapter.verses : 0;
  // The sheet's own verses: the page under it may hold the same sura, whose ids come first.
  const at = useVerseInView(chapter, count, ref) ?? verse ?? 1;

  // The modes and settings are the sheet's second row, there to change from whatever state the body is in.
  const row = (
    <>
      <SuraRow state={state} mode={mode} chapter={chapter} verses={count} onChoose={choose} />
      <SuraListen chapter={chapter} at={at} />
      {read.state === "done" ? (
        <SuraMenu
          chapter={chapter}
          title={read.value.chapter.title}
          book={bookEdition(state, mode === "reading")}
          selectable={mode !== "reading"}
        />
      ) : null}
    </>
  );

  if (read.state === "failed")
    return (
      <>
        {row}
        <Shell width="narrow">
          <StudyFailed what="sura" onRetry={() => setAttempt((n) => n + 1)} />
        </Shell>
      </>
    );
  if (read.state !== "done" || (tiles && words.state === "loading"))
    return (
      <>
        {row}
        <PageSheetProgress />
      </>
    );

  const { chapter: sura, verses: all } = read.value;
  const opening = all.find((v) => v.verse === 0);
  const verses = all.filter((v) => v.verse > 0);
  const focused = verse && verses.some((v) => v.verse === verse) ? verse : null;
  const body = { state, chapter: sura, verses, opening, focused, link: verseHref };
  const t = TRANSLATIONS[state.primary];

  return (
    <div ref={ref} dir={t.dir} lang={t.lang}>
      {row}
      <SuraVisit chapter={sura.number} verses={sura.verses} landed={verse ?? null} />
      <SuraCover chapter={sura} as="h2" />
      {/* Reading keeps a page's measure, or two of them facing; the rest read at the column. */}
      <Shell
        width={mode === "reading" ? (paired ? "wide" : "reading") : "narrow"}
        className="pt-md"
      >
        <KeepPlace
          chapter={sura.number}
          verses={sura.verses}
          layout={`${mode} ${readerHref(state)}`}
        />
        {focused ? <ScrollTo target={quranWork.anchor(sura.number, focused)} within={ref} /> : null}
        <article className="flex flex-col pb-lg">
          {mode === "reading" ? (
            <ReadingBody {...body} />
          ) : tiles && words.state === "done" ? (
            <WordsBody {...body} words={words.value} />
          ) : (
            <VersesBody {...body} words={words.state === "done" ? words.value : null} />
          )}
        </article>
      </Shell>
    </div>
  );
}
