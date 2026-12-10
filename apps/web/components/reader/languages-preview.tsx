"use client";

import { FOOTNOTE_MARK, TRANSLATIONS } from "@ws/quran";
import { Verse } from "@ws/reader";
import { Text } from "@ws/ui";
import { browserQuran } from "../../lib/quran/browser";
import type { ReaderState } from "../../lib/reader/href";
import { verseView } from "../../lib/reader/verse-view";
import { useAsync } from "../../lib/use-async";
import { type PageWord, type RootGlance, RootsProvider, VerseWords } from "./verse-words";

/** 2:20 carries a subtitle and a footnote, so every switch in the sheet changes something. */
const AT = { chapter: 2, verse: 20 } as const;

/**
 * One verse as the reader draws it in the settings chosen, beneath them in the languages sheet,
 * so a switch shows what it does before a sura is opened, as the app's sheet shows it
 * (`LanguagesPreview`). The reader's own card (`Verse` on the card surface, as `VersesBody` sets
 * it, or with Word by word on as `WordsBody` does), held still: a preview, not a verse to act on. Read again whenever the languages or the
 * words change; the other switches only show or hide what is already read.
 */
export function LanguagesPreview({ state }: { state: ReaderState }) {
  const withWords = state.arabic && state.words;
  const read = useAsync(
    `languages-preview:${state.primary}:${state.also.join(",")}:${withWords}`,
    async () => {
      const quran = browserQuran();
      const [verses, others, words] = await Promise.all([
        quran.verses(AT, state.primary),
        Promise.all(state.also.map((t) => quran.verses(AT, t))),
        withWords ? quran.words(AT.chapter, AT.verse) : Promise.resolve([]),
      ]);
      const v = verses[0];
      if (!v) return null;
      const alternates = state.also.map((translation, i) => ({
        translation,
        text: others[i]?.[0]?.plain ?? "",
      }));
      const roots: Record<string, RootGlance> = {};
      const line = (words.find((w) => w.verse === AT.verse)?.words ?? []).map((w): PageWord => {
        if (w.root && !roots[w.root]) roots[w.root] = { gist: w.gist };
        return [w.arabic, w.transliterated, w.gloss, w.root];
      });
      return { verse: { ...v, alternates }, line, roots };
    },
  );
  const t = TRANSLATIONS[state.primary];
  if (read.state === "failed")
    return (
      <Text font="subhead" color="tertiary">
        The verse could not be read.
      </Text>
    );
  if (read.state !== "done" || !read.value) return <div className="min-h-hit" aria-busy />;
  const { verse, line, roots } = read.value;
  return (
    <div inert dir={t.dir} lang={t.lang}>
      <RootsProvider roots={roots}>
        {withWords && line.length ? (
          // As the reader's Words body sets a verse (`WordsBody`): the words as tiles, each over
          // its meaning, in the Arabic's place, the translation beneath without its marks.
          <Verse
            surface="card"
            anchor={false}
            number={verse.verse}
            verseKey={verse.key}
            text={verse.plain}
            subtitle={state.subtitles ? verse.subtitle : undefined}
            words={
              <VerseWords chapter={AT.chapter} verse={AT.verse} words={line} transliteration />
            }
            wordCount={line.length}
            alternates={verseView(verse).alternates}
            showArabic={false}
            transliteration={verse.transliterated}
            showTransliteration={state.translit}
          />
        ) : (
          <Verse
            {...verseView(verse, state)}
            surface="card"
            anchor={false}
            number={verse.verse}
            footnoteMark={FOOTNOTE_MARK}
            showArabic={state.arabic}
            showTransliteration={state.translit}
          />
        )}
      </RootsProvider>
    </div>
  );
}
