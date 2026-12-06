"use client";

import {
  BookmarkGlyph,
  DocumentGlyph,
  EllipsisGlyph,
  GlyphButton,
  GlyphLink,
  InfoGlyph,
  Menu,
  Option,
  OptionList,
  PauseGlyph,
  PlayGlyph,
  SparkleGlyph,
} from "@ws/ui";
import { useRef, useState } from "react";
import { BOOKMARK_ADD, BOOKMARK_REMOVE } from "../../content/bookmarks";
import { ABOUT_VERSE, ASK_ABOUT_VERSE } from "../../content/quran";
import { RESULT_MENU } from "../../content/search";
import { aiConfigured } from "../../lib/ai";
import { beginVerseChat } from "../../lib/ai/chat-session";
import { verseBookmark } from "../../lib/bookmarks";
import { shortName } from "../../lib/quran/recitations";
import { useOverlay } from "../../lib/reader/overlay";
import { useBookmarks } from "../bookmarks/bookmarks";
import { useNoteVerse } from "../history/history";
import { CopyVerse } from "../reader-sheets/verse-parts";
import { useRecitation } from "./recitation";
import { SelectToggle, ShareVerse, useTextSheet, useVerseSelection } from "./verse-selection";

/**
 * The row of actions at the end of a verse card's key: what a reader reaches for most stands as
 * glyphs (recite from it on, where a recitation is published, which on the verse playing pauses
 * and resumes it; copy the verse; share its words; and the verse's own sheet, the info glyph, the
 * way to everything else about it, as a study's verse card offers it), and the rest wait in its
 * menu: keep it as a bookmark, show it as plain text to select or change (Text), and ask about it
 * in the chat (which rises in a sheet over the page and is kept as a tab). A new action joins the
 * menu unless it earns a place beside the glyphs. Without an AI service there is no chat to ask, so the menu has no ask. While the sheet's
 * verses are being chosen, the row is the verse's check alone.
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
  const bookmarks = useBookmarks();
  const [more, setMore] = useState(false);
  const control = useRef<HTMLSpanElement>(null);
  const key = `${chapter}:${verse}`;
  if (selection?.selecting) return <SelectToggle verseKey={key} text={text} />;
  // The verse playing, or paused: its button pauses and resumes it rather than starting again.
  const here = recitation?.current?.chapter === chapter && recitation.current.verse === verse;
  const playing = here && !recitation?.paused;
  const target = verseBookmark(chapter, verse);
  const kept = bookmarks?.has(target) ?? false;
  /** A choice in the menu closes it, and marks the verse as looked at in the history. */
  const choose = (act: () => void) => () => {
    setMore(false);
    noteVerse(chapter, verse);
    act();
  };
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
      <GlyphLink
        href={href}
        aria-label={ABOUT_VERSE.label(key)}
        title={ABOUT_VERSE.title}
        onClick={() => noteVerse(chapter, verse)}
      >
        <InfoGlyph />
      </GlyphLink>
      <span ref={control} className="inline-flex shrink-0">
        <GlyphButton
          aria-label={`${RESULT_MENU.more}, verse ${key}`}
          title={RESULT_MENU.more}
          aria-haspopup="menu"
          aria-expanded={more}
          onClick={() => setMore((o) => !o)}
        >
          <EllipsisGlyph vertical />
        </GlyphButton>
      </span>
      <Menu
        anchor={control}
        open={more}
        onClose={() => setMore(false)}
        trailing
        aria-label={`Verse ${key}`}
      >
        <OptionList>
          {bookmarks ? (
            <Option
              leading={<BookmarkGlyph filled={kept} aria-hidden />}
              title={kept ? BOOKMARK_REMOVE : BOOKMARK_ADD}
              disabled={bookmarks.list === null}
              onClick={choose(() => bookmarks.toggle(target))}
            />
          ) : null}
          <Option
            leading={<DocumentGlyph aria-hidden />}
            title={RESULT_MENU.text}
            onClick={choose(() => textSheet.read(text))}
          />
          {aiConfigured ? (
            <Option
              leading={<SparkleGlyph aria-hidden />}
              title={ASK_ABOUT_VERSE}
              onClick={choose(() => {
                beginVerseChat(key);
                open({ kind: "chat" });
              })}
            />
          ) : null}
        </OptionList>
      </Menu>
      {textSheet.sheet}
    </>
  );
}
