"use client";

import {
  FOOTNOTE_MARK,
  hasVerse,
  type Verse as QuranVerse,
  TRANSLATIONS,
  verseCount,
  type Word,
} from "@ws/quran";
import { PageSheetProgress, PageSheetRow, Verse, WordRow } from "@ws/reader";
import {
  Button,
  ChevronGlyph,
  ChipLink,
  DocumentGlyph,
  NavLink,
  PlayGlyph,
  ShareGlyph,
  Shell,
  SparkleGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { useMemo, useState } from "react";
import { ASK_ABOUT_VERSE } from "../../content/quran";
import { aiConfigured } from "../../lib/ai";
import { beginVerseChat } from "../../lib/ai/chat-session";
import { verseBookmark } from "../../lib/bookmarks";
import { browserQuran } from "../../lib/quran/browser";
import { type ReaderState, raise, searchHref, verseHref, withStack } from "../../lib/reader/href";
import { currentStack, useOverlay } from "../../lib/reader/overlay";
import { verseCopy } from "../../lib/reader/selection";
import { verseView } from "../../lib/reader/verse-view";
import { useAsync } from "../../lib/use-async";
import { BookmarkToggle } from "../bookmarks/bookmark-toggle";
import { useNoteVerse } from "../history/history";
import { useVerseVisit } from "../history/visits";
import { useRecitation } from "../reader/recitation";
import { shareWords, useTextSheet } from "../reader/verse-selection";
import { type PageWord, type RootGlance, RootsProvider, VerseWords } from "../reader/verse-words";
import { StudyVerse } from "../study-verse";
import { AiText } from "./ai-text";
import { StudyFailed, StudySection } from "./study-section";
import { CopyVerse, WordGlance } from "./verse-parts";

interface Detail {
  verse: QuranVerse;
  words: Word[];
}

/** The address with this sheet stepped to another verse, the sheets beneath as they are. */
const stepTo = (chapter: number, verse: number) =>
  withStack(
    `${window.location.pathname}${window.location.search}`,
    raise(currentStack(), { kind: "verse", chapter, verse }),
  );

/**
 * A verse's own sheet, the reference at its fullest: the verse's card as Verses draws it, its
 * subtitle above it and its footnotes beneath it, with the Arabic and its transliteration, each as
 * the reader has them on, what can be done with it, and the verse word by word (each word opening
 * its root). The steps to the verses
 * either side sit in the sheet's second row. Each part is a StudySection, so a new one (tafsir,
 * recitation, notes) is one more. Read in the browser.
 */
export function VerseStudy({
  verse: at,
  state,
  onRead,
}: {
  verse: { chapter: number; verse: number };
  state: ReaderState;
  /** Opens the verse in its sura: the page beneath when it is that sura, else a sheet over this one. */
  onRead: (chapter: number, verse: number) => void;
}) {
  const { chapter, verse } = at;
  const { open } = useOverlay();
  const recitation = useRecitation();
  const textSheet = useTextSheet();
  const noteVerse = useNoteVerse();
  const count = verseCount(chapter);
  // An address can name a verse past the sura's end (`open=verse:1:30`); that is not a failed
  // read, and asking again would never find it, so it is not asked for at all.
  const exists = hasVerse(chapter, verse);
  useVerseVisit(chapter, verse, exists);

  // A failed read is forgotten by the cache; asking again under a new key reads afresh.
  const [attempt, setAttempt] = useState(0);
  const read = useAsync(
    exists ? `verse:${chapter}:${verse}:${state.primary}:${attempt}` : null,
    async () => {
      const q = browserQuran();
      const [verses, words] = await Promise.all([
        q.verses({ chapter, verse }, state.primary),
        q.words(chapter, verse),
      ]);
      const v = verses[0];
      return v ? ({ verse: v, words: words[0]?.words ?? [] } satisfies Detail) : null;
    },
  );
  // The verse's note, and the verses it names, each with its own words in the reader's language
  // and its gist, as the app lists them. Notes are extra: one that fails to load, or a verse
  // without one, leaves the sheet as it was.
  const notes = useAsync(
    exists ? `verse-notes:${chapter}:${verse}:${state.primary}` : null,
    async () => {
      const q = browserQuran();
      const [note] = await q.verseNotes([`${chapter}:${verse}`]);
      if (!note) return null;
      const [related, texts] = await Promise.all([
        q.verseNotes(note.related),
        q.verseTexts(note.related, state.primary),
      ]);
      return { note, related, texts };
    },
  );
  const note = notes.state === "done" ? notes.value : null;
  // The gists are written in English, so they are shown to a reader reading in English.
  const gists = state.primary === "english";

  const detail: Detail | "failed" | "missing" | null = !exists
    ? "missing"
    : read.state === "done"
      ? (read.value ?? "missing")
      : read.state === "failed"
        ? "failed"
        : null;

  const steps = (
    <PageSheetRow
      aria-label="Verses"
      dir="ltr"
      className="flex min-h-hit items-center justify-between"
    >
      {verse > 1 ? (
        <NavLink
          href={stepTo(chapter, verse - 1)}
          data-sheet-step="true"
          font="label-sm"
          className="gap-xs"
        >
          <ChevronGlyph className="chevron-flush-start rotate-180" />
          {chapter}:{verse - 1}
        </NavLink>
      ) : (
        <span />
      )}
      {verse < count ? (
        <NavLink
          href={stepTo(chapter, verse + 1)}
          data-sheet-step="true"
          font="label-sm"
          className="gap-xs"
        >
          {chapter}:{verse + 1}
          <ChevronGlyph className="chevron-flush-end" />
        </NavLink>
      ) : null}
    </PageSheetRow>
  );

  if (!detail)
    return (
      <>
        {steps}
        <PageSheetProgress />
      </>
    );
  if (detail === "missing")
    return (
      <Shell width="narrow">
        <Text>
          There is no verse {chapter}:{verse}. Sura {chapter} has {count} verses.
        </Text>
      </Shell>
    );
  if (detail === "failed")
    return (
      <Shell width="narrow">
        {steps}
        <StudyFailed what="verse" onRetry={() => setAttempt((n) => n + 1)} />
      </Shell>
    );

  const { verse: v, words } = detail;
  const t = TRANSLATIONS[state.primary];
  const key = v.key;
  // The card is Verses' own, its subtitle above it and its footnotes beneath it as the reader
  // sets them, each where the reader has it on.
  const view = verseView(v, state);
  // What Copy takes, and Share and Text the same: the verse with what the reader has on.
  const copied = verseCopy(v, state);

  return (
    <Shell width="narrow">
      {steps}
      <VStack spacing="lg" dir="ltr" className="pb-lg">
        <VStack>
          <div dir={t.dir} lang={t.lang}>
            <Verse
              {...view}
              anchor={false}
              surface="card"
              contextHref={verseHref(state, chapter, verse)}
              number={v.verse}
              footnoteMark={FOOTNOTE_MARK}
              arabicWords={<ArabicLine chapter={chapter} verse={verse} words={words} />}
              showArabic={state.arabic}
              showTransliteration={state.translit}
              actions={
                <>
                  <CopyVerse text={copied} verseKey={key} />
                  <BookmarkToggle
                    target={verseBookmark(v.chapter, v.verse)}
                    name={`verse ${key}`}
                  />
                </>
              }
            />
          </div>
          <div className="flex flex-wrap gap-xs">
            <Button variant="primary" onClick={() => onRead(chapter, verse)}>
              Read in Sura {chapter}
              <ChevronGlyph />
            </Button>
            <Button
              onClick={() => {
                noteVerse(chapter, verse);
                void shareWords(copied);
              }}
            >
              <ShareGlyph />
              Share
            </Button>
            {recitation?.reciter ? (
              // The sura opens at the verse, as Read does, and the recitation plays from it there.
              <Button
                onClick={() => {
                  noteVerse(chapter, verse);
                  onRead(chapter, verse);
                  recitation.play(chapter, verse);
                }}
              >
                <PlayGlyph />
                Recite
              </Button>
            ) : null}
            <Button
              aria-haspopup="dialog"
              onClick={() => {
                noteVerse(chapter, verse);
                textSheet.read(copied);
              }}
            >
              <DocumentGlyph />
              Text
            </Button>
            {aiConfigured ? (
              <Button
                onClick={() => {
                  beginVerseChat(key);
                  open({ kind: "chat" });
                }}
              >
                <SparkleGlyph />
                {ASK_ABOUT_VERSE}
              </Button>
            ) : null}
          </div>
          {textSheet.sheet}
        </VStack>

        {words.length ? (
          // Folded until asked for: the verse stands above it, and the words are a long read.
          <StudySection title="Word by word" fold="folded">
            <WordRow
              aria-label={`Verse ${key}, word by word`}
              words={words}
              glance={(i) => {
                const w = words[i];
                return w ? (
                  <WordGlance transliterated={w.transliterated} root={w.root} gist={w.gist} />
                ) : null;
              }}
              onChoose={(i) => {
                const w = words[i];
                if (w?.root)
                  open({
                    kind: "root",
                    root: w.root,
                    word: { chapter, verse, position: w.position },
                  });
              }}
            />
          </StudySection>
        ) : null}

        {note?.note.related.length ? (
          <StudySection title="Related verses" fold="open">
            <VStack spacing="lg">
              {note.note.related.map((k) => {
                const [c, n] = k.split(":").map(Number);
                const gist = note.related.find((r) => r.key === k)?.gist;
                const words = note.texts.find((r) => r.key === k)?.text;
                // Compact, to compare with the verse above: the translation alone, its info
                // glyph opening the verse's own sheet for the rest. Beneath it, its gist set as
                // every AI text is (`AiText`), on the page rather than on the verse's card.
                return (
                  <VStack key={k} spacing="sm">
                    <StudyVerse
                      verseKey={k}
                      quoted={words ?? ""}
                      state={state}
                      about={stepTo(c ?? chapter, n ?? verse)}
                      compact
                    />
                    {gists && gist ? <AiText text={gist} state={state} /> : null}
                  </VStack>
                );
              })}
            </VStack>
          </StudySection>
        ) : null}

        {note?.note.topics.length ? (
          <StudySection title="Topics" fold="open">
            <div className="flex flex-wrap gap-xs">
              {note.note.topics.map((topic) => (
                <ChipLink key={topic} href={searchHref(state, topic)}>
                  {topic}
                </ChipLink>
              ))}
            </div>
          </StudySection>
        ) : null}
      </VStack>
    </Shell>
  );
}

/**
 * The verse's Arabic as Verses sets it, a line of words to glance at and open, from the words the
 * sheet has read.
 */
function ArabicLine({ chapter, verse, words }: { chapter: number; verse: number; words: Word[] }) {
  const line = useMemo<PageWord[]>(
    () => words.map((w) => [w.arabic, w.transliterated, w.gloss, w.root] as const),
    [words],
  );
  const roots = useMemo(() => {
    const out: Record<string, RootGlance> = {};
    for (const w of words) if (w.root && !out[w.root]) out[w.root] = { gist: w.gist };
    return out;
  }, [words]);
  if (!line.length) return null;
  return (
    <RootsProvider roots={roots}>
      <VerseWords chapter={chapter} verse={verse} words={line} layout="line" />
    </RootsProvider>
  );
}
