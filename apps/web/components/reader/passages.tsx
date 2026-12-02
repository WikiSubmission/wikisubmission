import {
  type ChapterReading,
  FOOTNOTE_MARK,
  formatRef,
  isRange,
  type VerseKey,
  type VerseRange,
} from "@ws/quran";
import { Verse } from "@ws/reader";
import { ButtonLink, ChevronGlyph } from "@ws/ui";
import { type ReaderState, verseHref } from "../../lib/reader/href";
import { verseCopy } from "../../lib/reader/selection";
import { verseView } from "../../lib/reader/verse-view";
import { FoldingSection } from "./folding-section";
import { Choosable } from "./verse-selection";

/**
 * A curated set of passages, one group per reference, each read as in the book and followed
 * by the way into its sura at that verse, under a heading that folds it away: a list of
 * references searched, and a theme's or a figure's page. The passages read in context as results
 * do (`data-in-context`): a verse's number and Continue raise the sura's sheet at that verse, not
 * the verse's own.
 */
export function Passages({
  refs,
  readings,
  notes,
  state,
  dir,
  lang,
}: {
  refs: Array<VerseKey | VerseRange>;
  readings: ChapterReading[];
  /**
   * Each passage's footnotes by verse key, keyed by its reference, as the passage read alone
   * places them: a note on several verses under the first verse of the passage with its mark.
   */
  notes: ReadonlyMap<string, ReadonlyMap<string, string[]>>;
  state: ReaderState;
  dir: "ltr" | "rtl";
  lang: string;
}) {
  const byChapter = new Map(readings.map((r) => [r.chapter.number, r]));
  return (
    <div className="flex flex-col gap-section-md" data-in-context>
      {refs.map((ref) => {
        const reading = byChapter.get(ref.chapter);
        if (!reading) return null;
        const [from, to] = isRange(ref) ? [ref.from, ref.to] : [ref.verse, ref.verse];
        const verses = reading.verses.filter((v) => v.verse >= from && v.verse <= to);
        if (!verses.length) return null;
        const start = verseHref(state, ref.chapter, from);
        const own = notes.get(formatRef(ref));
        return (
          <FoldingSection
            key={formatRef(ref)}
            title={`Sura ${ref.chapter}, ${reading.chapter.title}`}
            meta={formatRef(ref)}
          >
            <div className="flex flex-col" dir={dir} lang={lang}>
              {verses.map((v) => {
                const held = { ...v, footnotes: own?.get(v.key) ?? v.footnotes };
                return (
                  <Choosable key={v.key} verseKey={v.key} text={verseCopy(held, state)}>
                    <Verse
                      number={v.verse}
                      {...verseView(held, state)}
                      footnoteMark={FOOTNOTE_MARK}
                      showArabic={state.arabic}
                      showTransliteration={state.translit}
                      href={verseHref(state, ref.chapter, v.verse)}
                    />
                  </Choosable>
                );
              })}
            </div>
            <div>
              <ButtonLink variant="glass" href={start}>
                Continue: Sura {reading.chapter.number}, {reading.chapter.title}
                <ChevronGlyph />
              </ButtonLink>
            </div>
          </FoldingSection>
        );
      })}
    </div>
  );
}
