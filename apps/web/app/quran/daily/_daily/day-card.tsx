"use client";

import { BookGlyph, Button, cn, TabsGlyph, Text } from "@ws/ui";
import { DayCover } from "../../../../components/day-cover";
import { DAILY } from "../../../../content/daily";
import type { QuranDay } from "../../../../lib/daily";
import { dayLabel } from "../../../../lib/practices";

/**
 * The selected day's card, led by its cover: the kind of day as a clear capsule (a passage or a
 * topic) beside its date, the title and its place in the Quran; then Cards, which leads where the
 * day has them, beside Learn. A day to come says when it opens.
 */
export function DayCard({
  date,
  today,
  day,
  place,
  onCards,
  onStudy,
}: {
  date: string;
  today: string;
  day: QuranDay | null;
  /** The day's place in the Quran: "Sura 12, Joseph · 12:4 to 20". */
  place: string | null;
  onCards: () => void;
  onStudy: () => void;
}) {
  const future = date > today;
  const weekday = dayLabel(date, { weekday: "long", month: "long", day: "numeric" });
  if (!day)
    return (
      <DayCover chapter={null} sizes="100vw">
        <Text font="subhead" color="secondary">
          {weekday}
        </Text>
        <Text font="body" color="primary">
          {DAILY.noDay}
        </Text>
      </DayCover>
    );

  return (
    <DayCover
      chapter={day.cover}
      // The leading column on a desk, the page's width below.
      sizes="(min-width: 1024px) 680px, 100vw" // tokens-allow: a responsive image hint for the browser, not a visual value
      label={day.title}
    >
      <Text as="div" font="label-sm" color="secondary" className="day-cover-eyebrow">
        <span className="day-cover-pill bar-float">
          <Text as="span" font="caption" weight="semibold" color="primary">
            {day.kind === "passage" ? DAILY.passage : DAILY.topic}
          </Text>
        </span>
        <span>{weekday}</span>
      </Text>
      <Text as="h2" font="title">
        {day.title}
      </Text>
      {place ? (
        <Text font="subhead" color="secondary">
          {place}
        </Text>
      ) : null}
      {future ? (
        <Text font="subhead" color="secondary">
          {DAILY.opensOn(weekday)}
        </Text>
      ) : (
        <div className="day-cover-actions">
          {day.cards ? (
            <Button variant="primary" size="large" className="day-cover-lead" onClick={onCards}>
              <TabsGlyph />
              {DAILY.cards}
            </Button>
          ) : null}
          <Button
            variant={day.cards ? "glass" : "primary"}
            size="large"
            className={cn(!day.cards && "day-cover-lead")}
            onClick={onStudy}
          >
            <BookGlyph />
            {DAILY.study}
          </Button>
        </div>
      )}
    </DayCover>
  );
}
