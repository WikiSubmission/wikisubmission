"use client";

import {
  DocumentGlyph,
  GlyphButton,
  GlyphLink,
  InfoGlyph,
  PauseGlyph,
  PlayGlyph,
  SparkleGlyph,
} from "@ws/ui";
import { ASK_ABOUT_VERSE } from "../../content/quran";
import { aiConfigured } from "../../lib/ai";
import { verseBookmark } from "../../lib/bookmarks";
import { shortName } from "../../lib/quran/recitations";
import { askAbout } from "../../lib/reader/href";
import { useOverlay } from "../../lib/reader/overlay";
import { BookmarkToggle } from "../bookmarks/bookmark-toggle";
import { useNoteVerse } from "../history/history";
import { CopyVerse } from "../reader-sheets/verse-parts";
import { useRecitation } from "./recitation";
import { SelectToggle, ShareVerse, useTextSheet, useVerseSelection } from "./verse-selection";

/**
 * The row of actions at the end of a verse card's key: recite from it on (where a recitation is
 * published; on the verse playing it pauses and resumes), copy the verse, share its words, keep it
 * as a bookmark, show it as plain text to select or change (Text), ask about it in the chat (which rises in a sheet over the page and is kept as a tab), and the
 * verse's own sheet, the last and the way to everything else about it. New quick actions join this row. Without an AI service there is no
 * chat to ask, so the row has no ask. While the sheet's verses are being chosen, the row is the
 * verse's check alone.
 */
export function VerseActions({
  chapter,
  verse,
  text,
  href,
}: {
  chapter: number;
  verse: number;
  /** The verse as copied (`verseCopy`): its key first, with what the reader has on. */
  text: string;
  /** The verse's sheet over the page. */
  href: string;
}) {
  const { open } = useOverlay();
  const recitation = useRecitation();
  const selection = useVerseSelection();
  const noteVerse = useNoteVerse();
  const textSheet = useTextSheet();
  const key = `${chapter}:${verse}`;
  if (selection?.selecting) return <SelectToggle verseKey={key} text={text} />;
  // The verse playing, or paused: its button pauses and resumes it rather than starting again.
  const here = recitation?.current?.chapter === chapter && recitation.current.verse === verse;
  const playing = here && !recitation?.paused;
  return (
    <>
      {recitation?.reciter ? (
        <GlyphButton
          aria-label={
            playing ? `Pause verse ${key}` : here ? `Play verse ${key}` : `Recite from verse ${key}`
          }
          title={
            playing ? "Pause" : here ? "Play" : `Recite from here, ${shortName(recitation.reciter)}`
          }
          onClick={() => {
            noteVerse(chapter, verse);
            if (here) recitation.toggle();
            else recitation.play(chapter, verse);
          }}
        >
          {playing ? <PauseGlyph /> : <PlayGlyph />}
        </GlyphButton>
      ) : null}
      <CopyVerse text={text} verseKey={key} />
      <ShareVerse text={text} verseKey={key} />
      <BookmarkToggle target={verseBookmark(chapter, verse)} name={`verse ${key}`} />
      <GlyphButton
        aria-label={`Verse ${key} as text`}
        aria-haspopup="dialog"
        title="Text"
        onClick={() => {
          noteVerse(chapter, verse);
          textSheet.read(text);
        }}
      >
        <DocumentGlyph />
      </GlyphButton>
      {aiConfigured ? (
        <GlyphButton
          aria-label={`Ask about verse ${key}`}
          title={ASK_ABOUT_VERSE}
          onClick={() => {
            noteVerse(chapter, verse);
            open({ kind: "chat" }, askAbout(key));
          }}
        >
          <SparkleGlyph />
        </GlyphButton>
      ) : null}
      <GlyphLink href={href} aria-label={`About verse ${key}`} title="About this verse">
        <InfoGlyph />
      </GlyphLink>
      {textSheet.sheet}
    </>
  );
}
