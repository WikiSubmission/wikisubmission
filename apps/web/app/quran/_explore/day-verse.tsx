"use client";

import { Button, Card, NavLink, RefreshGlyph, Text } from "@ws/ui";
import { useCallback, useEffect, useState, useTransition } from "react";
import { localDay } from "../../../lib/daily/days";
import type { DayVerseCard, DayVerseWords } from "../../../lib/quran";
import { type ChapterSummary, plainState, verseHref } from "../../../lib/reader/href";
import { useShownChapters } from "../../../lib/reader/shown-chapters";

/** Any verse of the book, each as likely as any other, so a long sura is found as often as it holds verses. */
function pickVerse(chapters: ChapterSummary[]): { chapter: number; verse: number } {
  const total = chapters.reduce((n, c) => n + c.verses, 0);
  let at = Math.floor(Math.random() * total);
  for (const c of chapters) {
    if (at < c.verses) return { chapter: c.number, verse: at + 1 };
    at -= c.verses;
  }
  return { chapter: 1, verse: 1 };
}

/**
 * The day's verse on a card, as the app's `DayVerse` sets it: the day's theme as its caption,
 * the verse whole in the book's voice, its citation beneath, a press opening it in its sura.
 * Another verse, at the card's head, draws one from the whole book in its place (its words read
 * from `/api/verse`) for as long as the page stands; a reload opens on the day's verse again.
 *
 * The page is rendered once for everyone, on UTC's day (`day`). Where the reader's own calendar is
 * on another, their day's card is read once the page is in (`/api/verse?day=`) and takes the
 * rendered one's place; a read that fails leaves the rendered one. No card is drawn while there
 * is none to show. `compact`, on the home page's row, sets the verse at the body's size in three
 * lines at most and leaves drawing another to the Quran's front.
 */
export function DayVerse({
  day,
  card,
  chapters,
  compact = false,
}: {
  day: string;
  card: DayVerseCard | null;
  chapters: ChapterSummary[];
  compact?: boolean;
}) {
  const [own, setOwn] = useState<DayVerseCard | null>(null);
  const [drawn, setDrawn] = useState<DayVerseWords | null>(null);
  const [pending, start] = useTransition();
  const current = own ?? card;
  const drawnOrToday = drawn ?? current?.today;
  // The sura's name in the reader's language; the verse's own words stay as read.
  const sura = useShownChapters(chapters).find((c) => c.number === drawnOrToday?.chapter);
  useEffect(() => {
    const mine = localDay();
    if (mine === day) return;
    let live = true;
    fetch(`/api/verse?day=${mine}`)
      .then((res) => (res.ok ? (res.json() as Promise<DayVerseCard>) : null))
      .then((read) => {
        if (live && read) setOwn(read);
      })
      .catch(() => {
        // The day could not be read: the card the page arrived with stands.
      });
    return () => {
      live = false;
    };
  }, [day]);
  const draw = useCallback(() => {
    const next = pickVerse(chapters);
    start(async () => {
      try {
        const res = await fetch(`/api/verse?chapter=${next.chapter}&verse=${next.verse}`);
        if (!res.ok) return;
        setDrawn((await res.json()) as DayVerseWords);
      } catch {
        // The verse could not be read: the one shown stands.
      }
    });
  }, [chapters]);
  if (!current || !drawnOrToday) return null;
  const shown = sura ? { ...drawnOrToday, title: sura.title } : drawnOrToday;
  const theme = current.theme;
  const href = verseHref(plainState, shown.chapter, shown.verse);
  return (
    <Card className="flex flex-col gap-sm" aria-busy={pending || undefined}>
      <span className="flex items-center justify-between gap-sm">
        <Text as="span" font="caption" color="tertiary" className="line-clamp-1 uppercase">
          {drawn ? "Another verse" : theme}
        </Text>
        {compact ? null : (
          <Button
            variant="glass"
            size="small"
            aria-label="Another verse"
            disabled={pending}
            onClick={draw}
          >
            <RefreshGlyph className="glyph-text" />
          </Button>
        )}
      </span>
      {/* The verse and its citation are the way into its sura; the button above stays outside the
          link. The verse stands under the theme and the citation at the card's foot, however tall
          the row stands. */}
      <NavLink href={href} className="flex flex-1 flex-col items-start gap-xs rounded-control">
        <Text as="span" font={compact ? "body" : "quote"} className={compact ? "line-clamp-3" : ""}>
          {`“${shown.text}”`}
        </Text>
        <Text as="span" font="subhead" color="secondary" className="mt-auto">
          {shown.title}, {shown.chapter}:{shown.verse}
        </Text>
      </NavLink>
    </Card>
  );
}
