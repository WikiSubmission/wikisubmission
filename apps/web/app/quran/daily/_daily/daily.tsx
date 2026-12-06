"use client";

import { site } from "@ws/site";
import { designTokens } from "@ws/tokens";
import { cover } from "@ws/ui/covers";
import { useEffect, useMemo, useRef, useState } from "react";
import { DAILY } from "../../../../content/daily";
import {
  followToday,
  keyOf,
  monthOf,
  passageLabel,
  type QuranDay,
  visibleRange,
} from "../../../../lib/daily";
import { type DayDetail, dayDetail, daysBetween } from "../../../../lib/daily/api";
import { addDays } from "../../../../lib/daily/days";
import { dayLabel } from "../../../../lib/practices";
import { Calendar } from "./calendar";
import { DayCard } from "./day-card";
import { Deck, useDeck } from "./deck";
import { Failed, Waiting } from "./states";
import { StudySheet } from "./study";
import { useToday } from "./use-today";
import "./daily.css";

/** Whether the screen is a phone's: below the narrow breakpoint, where the calendar is a strip. */
function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(`(width < ${designTokens.breakpoint.md}px)`);
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return narrow;
}

/** The day's place in the Quran, as its card and its study say it: "Sura 12, Joseph · 12:4 to 20". */
function placeOf(day: QuranDay, names: readonly string[]): string | null {
  const chapter = keyOf(day.from)?.chapter ?? day.cover;
  if (!chapter) return null;
  const sura = DAILY.sura(chapter, names[chapter - 1] ?? null);
  const passage = passageLabel(day.from, day.to);
  return passage ? `${sura} · ${passage}` : sura;
}

/** Every day from one to another, both included. */
function daysFrom(from: string, to: string): string[] {
  const all: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) all.push(d);
  return all;
}

/**
 * The Daily reading: one page for the day, in the Quran's sheet. The calendar of covers (the
 * month on a desk, a strip on a phone), then the day chosen beneath it, its card led by its cover.
 * Today is the reader's own calendar's, known only once the page is in the browser, and moves on
 * at midnight or when the tab is shown again on a new day. Choosing a day names it in the address
 * (`/quran/daily/<yyyy-mm-dd>`) without leaving the page; Flashcards opens the deck over it
 * (`?cards`), and Learn a sheet. The calendar reads only the days it shows; a read that fails says
 * so with Try again, the days already read staying in place.
 */
export function DailyView({ initial, names }: { initial: string | null; names: string[] }) {
  const narrow = useNarrow();
  const deck = useDeck();
  const today = useToday();
  const [selected, setSelected] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [strip, setStrip] = useState(true);
  /** The days read so far: a day, or null for a date read with no day written. */
  const [days, setDays] = useState<Record<string, QuranDay | null>>({});
  const [read, setRead] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  /** Each chosen day read whole (its study and cards): null for none written, or a failed read. */
  const [details, setDetails] = useState<Record<string, DayDetail | null | "failed">>({});
  const [studying, setStudying] = useState(false);

  // The reader's calendar is the browser's, known only once it runs. Today or later on a day's
  // address is today's page. When the day turns, today's reader moves on with it, and the
  // calendar and the day are read again.
  const was = useRef<string | null>(null);
  useEffect(() => {
    if (!today) return;
    const before = was.current;
    was.current = today;
    if (before === null) {
      const day = initial && initial < today ? initial : today;
      if (initial && initial >= today) window.history.replaceState(null, "", site.daily);
      setSelected(day);
      setMonth(monthOf(day));
      return;
    }
    if (before === today) return;
    const next = selected ? followToday(selected, before, today) : today;
    if (next !== selected) {
      setSelected(next);
      setMonth(monthOf(next));
    }
    setDetails({});
    setAttempt((n) => n + 1);
  }, [today, initial, selected]);

  const shownStrip = strip && narrow;
  const range = useMemo(
    () => (today && selected && month ? visibleRange(month, selected, today, shownStrip) : null),
    [today, selected, month, shownStrip],
  );
  const from = range?.from;
  const to = range?.to;

  // The days the calendar shows, and no others: an old day's address reads its own month.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` reads them again
  useEffect(() => {
    if (!from || !to) return;
    let live = true;
    setRead("loading");
    daysBetween(from, to).then(
      (got) => {
        if (!live) return;
        const byDate = new Map(got.map((d) => [d.date, d]));
        setDays((d) => {
          const next = { ...d };
          for (const date of daysFrom(from, to)) next[date] = byDate.get(date) ?? null;
          return next;
        });
        setRead("ready");
      },
      () => live && setRead("failed"),
    );
    return () => {
      live = false;
    };
  }, [from, to, attempt]);

  // The day chosen, whole: its study and its cards. A failed read waits for Try again.
  useEffect(() => {
    if (!selected || selected in details) return;
    let live = true;
    dayDetail(selected).then(
      (got) => live && setDetails((d) => ({ ...d, [selected]: got })),
      () => live && setDetails((d) => ({ ...d, [selected]: "failed" })),
    );
    return () => {
      live = false;
    };
  }, [selected, details]);
  const retryDetail = () =>
    setDetails((d) => {
      if (!selected) return d;
      const { [selected]: _, ...rest } = d;
      return rest;
    });

  const choose = (d: string) => {
    if (!today) return;
    setSelected(d);
    if (shownStrip) setMonth(monthOf(d));
    // A day come names itself in the address; a day to come leaves the address as it is.
    if (d <= today)
      window.history.replaceState(null, "", d === today ? site.daily : `${site.daily}/${d}`);
  };

  if (!today || !selected || !month) return <Waiting />;
  const anything = Object.keys(days).length > 0;
  // One wait, the same star in the same place as the page's own while it loads, until the days
  // are first read; a first read that fails is the page's one line, with Try again.
  if (!anything && read === "loading") return <Waiting />;
  const retryDays = () => setAttempt((n) => n + 1);
  if (!anything && read === "failed") return <Failed retry={retryDays} />;

  /** The day chosen: undefined until read, null where none is written. */
  const day = days[selected];
  const known = range ? daysFrom(range.from, range.to).every((d) => d in days) : false;
  const come = selected <= today;
  const place = day ? placeOf(day, names) : null;
  const detail = details[selected];
  const study =
    detail === undefined || detail === "failed" ? detail : detail === null ? null : detail.study;
  const cards =
    detail === undefined || detail === "failed" ? detail : detail === null ? [] : detail.cards;
  const art = day
    ? {
        picture: day.cover ? cover("sura", day.cover) : undefined,
        title: day.title,
        line: passageLabel(day.from, day.to) ?? place ?? "",
      }
    : null;

  return (
    <>
      <div className="daily">
        <Calendar
          month={month}
          today={today}
          selected={selected}
          days={days}
          strip={shownStrip}
          narrow={narrow}
          failure={read === "failed" ? <Failed retry={retryDays} /> : null}
          known={known}
          onStrip={(on) => {
            setStrip(on);
            setMonth(monthOf(selected));
          }}
          onMonth={setMonth}
          onSelect={choose}
        />
        <div className="daily-day">
          {day === undefined ? (
            read === "failed" ? null : (
              <Waiting />
            )
          ) : (
            <DayCard
              date={selected}
              today={today}
              day={day}
              place={place}
              onCards={deck.show}
              onStudy={() => setStudying(true)}
            />
          )}
        </div>
      </div>
      {day ? (
        <StudySheet
          open={studying}
          day={day}
          study={study}
          place={place}
          names={names}
          onRetry={retryDetail}
          onClose={() => setStudying(false)}
        />
      ) : null}
      {deck.open && come ? (
        <Deck
          key={selected}
          label={`${DAILY.cards} · ${day?.title ?? dayLabel(selected)}`}
          art={art}
          cards={cards}
          onRetry={retryDetail}
          onClose={deck.close}
        />
      ) : null}
    </>
  );
}
