"use client";

import { site } from "@ws/site";
import {
  BookGlyph,
  Button,
  ButtonLink,
  CalendarGlyph,
  focusRing,
  LinkElement,
  TabsGlyph,
  Text,
} from "@ws/ui";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { DayCover } from "../../../components/day-cover";
import { DAILY } from "../../../content/daily";
import { keyOf, passageLabel } from "../../../lib/daily";
import { type DayDetail, dayDetail } from "../../../lib/daily/api";
import { DECK_PARAM } from "../../../lib/daily/cards";
import { localDay } from "../../../lib/daily/days";
import { dayLabel } from "../../../lib/practices";

/** The Learn sheet, loaded once Learn is pressed rather than with the front page. */
const StudySheet = dynamic(() => import("../daily/_daily/study").then((m) => m.StudySheet));

/**
 * The Daily reading at the head of the Quran's front, the first card of its row: the day's cover,
 * whether it is a passage day or a topic, its title and passage. The card opens the Daily reading;
 * Learn (the day's study, raised here as the page raises it) and Flashcards (the day's deck,
 * opened there) stand at its foot, Learn leading, each only where the day has it. The day is the reader's own
 * calendar's, read in the browser: nothing stands until it is read, then the card fades in; a day
 * not written, or a read that fails, shows no card.
 */
export function DailyCard({ names }: { names: readonly string[] }) {
  const [read, setRead] = useState<DayDetail | null>(null);
  const [learning, setLearning] = useState(false);
  useEffect(() => {
    let live = true;
    dayDetail(localDay()).then(
      (got) => live && setRead(got),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  if (!read) return null;
  const { day, study, cards } = read;
  const chapter = keyOf(day.from)?.chapter ?? day.cover ?? null;
  const passage = passageLabel(day.from, day.to);
  const place = chapter ? [DAILY.sura(chapter, null), passage].filter(Boolean).join(" · ") : null;
  return (
    <>
      <DayCover
        chapter={day.cover}
        size="fill"
        enter
        // As the row's other cards: half the page's column from the narrow breakpoint, most of a
        // phone's below.
        sizes="(min-width: 1280px) 595px, (min-width: 768px) 50vw, 83vw" // tokens-allow: a responsive image hint for the browser, not a visual value
        label={day.title}
        corner={
          <ButtonLink
            variant="glass"
            size="small"
            href={site.daily}
            aria-label={DAILY.calendar(dayLabel(day.date))}
          >
            <CalendarGlyph />
            {dayLabel(day.date, { month: "long", day: "numeric" })}
          </ButtonLink>
        }
      >
        <div className="day-cover-eyebrow">
          <span className="day-cover-pill bar-float">
            <Text as="span" font="caption" weight="semibold" color="primary">
              {day.kind === "passage" ? DAILY.passage : DAILY.topic}
            </Text>
          </span>
        </div>
        <Text as="h3" font="title">
          {/* The title is the card's link; it covers the card, under the actions at its foot. */}
          <LinkElement href={site.daily} className={`day-cover-link ${focusRing}`}>
            {day.title}
          </LinkElement>
        </Text>
        {place ? (
          <Text font="subhead" color="secondary">
            {place}
          </Text>
        ) : null}
        {cards.length || study ? (
          <div className="day-cover-actions">
            {study ? (
              <Button variant="primary" onClick={() => setLearning(true)}>
                <BookGlyph />
                {DAILY.study}
              </Button>
            ) : null}
            {cards.length ? (
              <ButtonLink variant="glass" href={`${site.daily}?${DECK_PARAM}`}>
                <TabsGlyph />
                {DAILY.cards}
              </ButtonLink>
            ) : null}
          </div>
        ) : null}
      </DayCover>
      {learning ? (
        <StudySheet
          open
          day={day}
          study={study}
          place={place}
          names={names}
          onRetry={() => {}}
          onClose={() => setLearning(false)}
        />
      ) : null}
    </>
  );
}
