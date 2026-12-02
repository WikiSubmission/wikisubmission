"use client";

import { ChevronGlyph, GlyphButton, Text, TextButton } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import type { ReactNode } from "react";
import { CoverImage } from "../../../../components/cover-image";
import { DAILY } from "../../../../content/daily";
import { monthCells, monthOf, type QuranDay, shiftMonth, stripDays } from "../../../../lib/daily";
import { addDays } from "../../../../lib/daily/days";
import { dayLabel } from "../../../../lib/practices";
import { LockGlyph } from "./glyphs";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A month's name, with its year when it is not this year's. */
const monthName = (month: string, today: string) =>
  dayLabel(`${month}-01`, {
    month: "long",
    ...(month.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  });

/** One day of the calendar: its cover and its number, locked while to come. */
function DayTile({
  date,
  day,
  today,
  selected,
  onSelect,
}: {
  date: string | null;
  day: QuranDay | undefined;
  today: string;
  selected: string;
  onSelect: (date: string) => void;
}) {
  if (!date) return <span className="daily-tile" data-blank aria-hidden />;
  const future = date > today;
  const picture = day?.cover ? cover("sura", day.cover) : undefined;
  return (
    <button
      type="button"
      className="daily-tile"
      data-future={future || undefined}
      data-today={date === today || undefined}
      data-plain={picture ? undefined : true}
      aria-pressed={date === selected}
      disabled={!day}
      aria-label={DAILY.dayTile(
        dayLabel(date, { weekday: "long", month: "long", day: "numeric" }),
        day?.title ?? null,
        future,
      )}
      onClick={() => onSelect(date)}
    >
      {picture ? (
        <CoverImage
          src={picture}
          sizes="(min-width: 1024px) 80px, 15vw" // tokens-allow: a responsive image hint for the browser, not a visual value
        />
      ) : null}
      <Text as="span" font="badge" weight="semibold" className="daily-tile-num">
        {Number(date.slice(8))}
      </Text>
      {future && day ? (
        <span className="daily-tile-lock">
          <LockGlyph />
        </span>
      ) : null}
    </button>
  );
}

/**
 * The calendar: sura covers, one a day, each with its number. Days to come are locked. On a desk
 * the month, with the way between months; on a phone a rolling strip of the five days before the
 * one chosen, that day and the next, with Month to open the rest and Week to fold it again. A read
 * that failed (`failure`) stands in place of the days it did not bring, or beneath the days
 * already read.
 */
export function Calendar({
  month,
  today,
  selected,
  days,
  strip,
  narrow,
  failure,
  known,
  onStrip,
  onMonth,
  onSelect,
}: {
  month: string;
  today: string;
  selected: string;
  /** The days read: a day, or null for a date with none written. */
  days: Record<string, QuranDay | null>;
  /** Show the phone's strip rather than the month. */
  strip: boolean;
  /** A phone: the strip and the month take turns. */
  narrow: boolean;
  /** The last read failed: its line with Try again. */
  failure: ReactNode;
  /** Every day shown has been read. */
  known: boolean;
  onStrip: (on: boolean) => void;
  onMonth: (month: string) => void;
  onSelect: (date: string) => void;
}) {
  const shown = strip ? stripDays(selected, today) : monthCells(month);
  const dows = strip ? shown.map((d) => (d ? dayLabel(d, { weekday: "short" }) : "")) : WEEKDAYS;
  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  // The months ahead hold nothing open, so the way on stops at the month tomorrow is in.
  const later = next <= monthOf(addDays(today, 1));
  return (
    <section className="daily-cal" aria-labelledby="daily-month">
      <div className="daily-cal-head">
        <Text as="h2" id="daily-month" font="heading">
          {monthName(strip ? selected.slice(0, 7) : month, today)}
        </Text>
        <div className="daily-cal-nav">
          {narrow ? (
            <TextButton font="label-sm" onClick={() => onStrip(!strip)}>
              {strip ? DAILY.monthView : DAILY.weekView}
            </TextButton>
          ) : null}
          {strip ? null : (
            <>
              <GlyphButton
                aria-label={DAILY.previousMonth(monthName(previous, today))}
                onClick={() => onMonth(previous)}
              >
                <ChevronGlyph direction="back" />
              </GlyphButton>
              <GlyphButton
                aria-label={DAILY.nextMonth(monthName(next, today))}
                disabled={!later}
                onClick={() => onMonth(next)}
              >
                <ChevronGlyph />
              </GlyphButton>
            </>
          )}
        </div>
      </div>
      {failure && !known ? (
        failure
      ) : (
        <div className="daily-week">
          {dows.map((w, i) => (
            <Text
              // biome-ignore lint/suspicious/noArrayIndexKey: a column is its place in the week
              key={i}
              as="span"
              font="badge"
              weight="semibold"
              className="daily-dow"
              aria-hidden
            >
              {w}
            </Text>
          ))}
          {shown.map((date, i) => (
            <DayTile
              key={date ?? `blank-${i}`}
              date={date}
              day={date ? (days[date] ?? undefined) : undefined}
              today={today}
              selected={selected}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
      {failure && known ? failure : null}
    </section>
  );
}
