"use client";

import { FOOTNOTE_MARK, TRANSLATIONS } from "@ws/quran";
import { Verse } from "@ws/reader";
import { GlyphLink, InfoGlyph } from "@ws/ui";
import { useState } from "react";
import { ABOUT_VERSE } from "../content/quran";
import { verseBookmark } from "../lib/bookmarks";
import { keyOf } from "../lib/daily";
import type { CardVerse } from "../lib/quran";
import { browserQuran } from "../lib/quran/browser";
import { plainState, type ReaderState, verseHref } from "../lib/reader/href";
import { verseCopy } from "../lib/reader/selection";
import { verseView } from "../lib/reader/verse-view";
import { preload, useAsync } from "../lib/use-async";
import { BookmarkToggle } from "./bookmarks/bookmark-toggle";
import { CopyVerse } from "./reader-sheets/verse-parts";

/** The read a study verse makes, by the key the page's cache keeps it under; none for a bad key. */
function verseRead(verseKey: string, state: ReaderState) {
  const at = keyOf(verseKey);
  if (!at) return null;
  return {
    key: `study-verse:${verseKey}:${state.primary}`,
    read: async () => {
      const [v] = await browserQuran().verses(
        { chapter: at.chapter, verse: at.verse },
        state.primary,
      );
      return v ?? null;
    },
  };
}

/**
 * Reads verses ahead of the cards that show them, so a fold over them opens on the verses whole
 * rather than on bare keys waiting for their text. Settles once every read has, read or failed.
 */
export function readVersesAhead(keys: readonly string[], state: ReaderState = plainState) {
  return Promise.allSettled(
    keys.flatMap((k) => {
      const r = verseRead(k, state);
      return r ? [preload(r.key, r.read)] : [];
    }),
  );
}

/**
 * A verse a study leans on, as the reader draws a verse quoted out of its place: the verse's own
 * card (`Verse` on the card surface), its full key heading it with Copy and Bookmark, the
 * translation, the Arabic beneath and its footnotes, read in the browser by its key. Until the
 * verse arrives, and where it cannot be read, the card holds the words the study quotes, so the
 * read never stands empty and nothing jumps as the rest fills in. The day's cards set their
 * verses with it too, in the reader's own settings (`state`) and with the way to each verse's
 * own sheet among its actions (`about`). A card's verse quotes no words, so the deck reads its
 * verses ahead (`readVersesAhead`) rather than open them as bare keys. Compact, it is the key and the translation alone, the
 * info glyph its one action, for verses set side by side to compare (a verse sheet's related
 * verses): the rest is a tap away on the verse's own sheet. Its key opens the verse in its sura, in
 * a new tab, since the card shows it alone. One that `arrives` in an answer being written comes in
 * with the house fade; one already there stands at once. A compact card given its verse (`held`,
 * read by the page that sets it) draws it from the first paint and reads nothing.
 */
export function StudyVerse({
  verseKey,
  quoted = "",
  state = plainState,
  about,
  compact = false,
  phrase,
  arrives = false,
  held,
}: {
  verseKey: string;
  /** The words a study quotes, held until the verse is read; a card's verse has none. */
  quoted?: string | undefined;
  /** The reader's language and what they have on; a plain reader's where it is not given. */
  state?: ReaderState | undefined;
  /** The address of the verse's own sheet, offered from its info glyph. */
  about?: string | undefined;
  /** The key and the translation alone, with no Arabic, other languages, footnotes or Copy. */
  compact?: boolean | undefined;
  /** On a compact card, the words of the translation to mark. */
  phrase?: string | undefined;
  /** Comes in with the house fade, where the answer it stands in is being written. */
  arrives?: boolean | undefined;
  /** A compact card's verse, already read where the page was built. */
  held?: CardVerse | undefined;
}) {
  // As it was when the card came: the answer ending does not cut the fade short.
  const [enters] = useState(arrives);
  const at = keyOf(verseKey);
  const t = TRANSLATIONS[state.primary];
  const r = verseRead(verseKey, state);
  const given = compact ? held : undefined;
  const read = useAsync(given ? null : (r?.key ?? null), async () => (r ? r.read() : null));
  const v = read.state === "done" ? read.value : null;
  const card = given ?? v;
  const inSura = at ? verseHref(state, at.chapter, at.verse) : undefined;
  const info = about ? (
    <GlyphLink href={about} aria-label={ABOUT_VERSE.label(verseKey)} title={ABOUT_VERSE.title}>
      <InfoGlyph />
    </GlyphLink>
  ) : null;
  return (
    <div dir={t.dir} lang={t.lang} className={enters ? "enter" : undefined}>
      {card && compact ? (
        <Verse
          surface="card"
          anchor={false}
          contextHref={inSura}
          verseKey={card.key}
          number={card.verse}
          text={card.text}
          phrase={phrase}
          footnoteMark={FOOTNOTE_MARK}
          showArabic={false}
          actions={info}
        />
      ) : v ? (
        <Verse
          {...verseView(v, state)}
          surface="card"
          anchor={false}
          contextHref={inSura}
          number={v.verse}
          footnoteMark={FOOTNOTE_MARK}
          showArabic={state.arabic}
          showTransliteration={state.translit}
          actions={
            <>
              <CopyVerse text={verseCopy(v, state)} verseKey={v.key} />
              <BookmarkToggle target={verseBookmark(v.chapter, v.verse)} name={`verse ${v.key}`} />
              {info}
            </>
          }
        />
      ) : (
        <Verse
          surface="card"
          anchor={false}
          contextHref={inSura}
          verseKey={verseKey}
          number={at?.verse ?? 0}
          text={quoted}
          showArabic={false}
          actions={info}
        />
      )}
    </div>
  );
}
