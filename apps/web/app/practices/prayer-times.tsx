"use client";

import type { PrayerEvent } from "@ws/db/contract";
import { site } from "@ws/site";
import {
  Button,
  Card,
  CardLink,
  ChevronGlyph,
  HStack,
  List,
  Meter,
  Pill,
  RefreshButton,
  Row,
  Spacer,
  SunGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  clockAt,
  PRAYER_LABELS,
  practicesGlance,
  prayerDay,
  type ReaderCity,
  standing,
  timeSince,
  timeUntil,
  zoneShort,
} from "../../lib/practices";
import { Schedule } from "./schedule";

/** A prayer begun within ten minutes, and one due within the hour: times close at hand. */
const JUST_BEGAN_MS = 10 * 60 * 1000;
const DUE_SOON_MS = 60 * 60 * 1000;

/**
 * Today's prayers at the city, as the app's Practices holds them: at the head, where the day
 * stands and what comes next ("It's noon. Afternoon in 2h 5m."), and a thin bar from the one to
 * the other, each end naming its moment over its time; then today's five prayers, the Schedule
 * opening the next 30 days, each row its time on the city's clock. Sunrise is not a row: it is not
 * a prayer, only the end of the dawn prayer's time, which the head says. The live row says how
 * long ago it began (in the danger ink within ten minutes), the next how long until it (in the
 * danger ink within the hour), and a prayer passed steps back to the third ink; after the night
 * prayer the dawn row is tomorrow's. Beneath, which city, when the times were read on its clock,
 * and a refresh; then the cards the page adds before Fasting (Prayer direction and Notifications,
 * for the reader's own city), Fasting, opening the month, and the cards after it (the city, the
 * community, the midpoint and Any place), in the app's order.
 */
export function PrayerTimes({
  city,
  now,
  own = true,
  place,
  before,
  cards,
}: {
  /** The city, the afternoon at the midpoint where the reader chose it. */
  city: ReaderCity;
  now: Date;
  /**
   * The reader's own city; false for a place looked up in Any place, whose own head tells where
   * the day stands and the place's clock, so neither the head nor the Updated line is drawn here.
   */
  own?: boolean;
  /** A line over the clock's, close above it: which city the times are for, and changing it. */
  place?: ReactNode;
  /** Cards before Fasting: Prayer direction and Notifications, for the reader's city. */
  before?: ReactNode;
  /** Cards after Fasting, the last on the page: the city's own, through Any place. */
  cards?: ReactNode;
}) {
  const [scheduling, setScheduling] = useState(false);
  const minute = Math.floor(now.getTime() / 60000);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the day is read again each minute, not each second.
  const day = useMemo(() => prayerDay(city, now), [city, minute]);
  const zone = city.timeZone;
  // When the times were last read: each minute on its own, or now when the reader asks.
  const [read, setRead] = useState(now);
  // biome-ignore lint/correctness/useExhaustiveDependencies: read again each minute, not each second.
  useEffect(() => setRead(new Date()), [minute]);
  const line = standing(day, now);
  const glance = practicesGlance(city, read);
  const row = (event: PrayerEvent, at: string | null) => {
    const live = day.current?.event === event;
    const next = day.next?.event === event;
    const shown = next && day.next?.tomorrow ? day.next.at : at;
    const passed = !live && !next && shown !== null && Date.parse(shown) < now.getTime();
    const since = live && day.current ? now.getTime() - Date.parse(day.current.at) : null;
    const until = next && day.next ? Date.parse(day.next.at) - now.getTime() : null;
    const pill =
      since !== null && day.current
        ? {
            words: `${timeSince(day.current.at, now)} ago`,
            tone: since < JUST_BEGAN_MS ? ("danger" as const) : ("live" as const),
          }
        : until !== null && day.next
          ? {
              words: `in ${timeUntil(day.next.at, now)}`,
              tone: until < DUE_SOON_MS ? ("danger" as const) : ("success" as const),
            }
          : null;
    const time = <time dateTime={shown ?? undefined}>{clockAt(shown, zone)}</time>;
    return (
      <Row
        key={event}
        title={
          // The name and its pill centered on one line, so the pill sits level with the name.
          <span className="inline-flex items-center gap-xs">
            {passed ? (
              <Text as="span" font="label" color="tertiary">
                {PRAYER_LABELS[event]}
              </Text>
            ) : (
              PRAYER_LABELS[event]
            )}
            {pill ? (
              <Pill size="small" tone={pill.tone}>
                {pill.words.toUpperCase()}
              </Pill>
            ) : null}
          </span>
        }
        trailing={
          passed ? (
            <Text as="span" font="subhead" color="tertiary">
              {time}
            </Text>
          ) : (
            time
          )
        }
        live={live}
      />
    );
  };
  return (
    <VStack spacing="lg" width="sheet">
      {own && line ? (
        <VStack spacing="md">
          <Text as="p" font="title">
            {line.lead}{" "}
            <Text as="span" font="title" color="secondary">
              {line.rest}
            </Text>
          </Text>
          {/* To sunrise while it is dawn, the end of the dawn prayer's time; else the next prayer. */}
          {day.current && day.upcoming ? (
            <Span from={day.current} to={day.upcoming} zone={zone} now={now} />
          ) : null}
        </VStack>
      ) : null}
      <VStack spacing="sm">
        <HStack>
          <Text as="h2" font="label">
            Today
          </Text>
          <Spacer />
          <Button size="small" onClick={() => setScheduling(true)}>
            Schedule
          </Button>
        </HStack>
        <List aria-label="Today's prayers">{day.rows.map((r) => row(r.event, r.at))}</List>
        <div>
          {place}
          {own ? (
            <Text font="caption">
              Updated <time dateTime={read.toISOString()}>{clockAt(read.toISOString(), zone)}</time>{" "}
              {zoneShort(zone, now)}.
              <RefreshButton onRefresh={() => setRead(new Date())} />
            </Text>
          ) : null}
          {/* When the sun rises, which the rows leave out since it is no prayer, as the app's
              footnote and widget say it, for the reader's city and a place looked up alike. */}
          {day.sunrise ? (
            <Text font="caption" className="flex items-center gap-xs">
              <SunGlyph aria-hidden className="size-icon-sm shrink-0" />
              <span>
                Sunrise at <time dateTime={day.sunrise}>{clockAt(day.sunrise, zone)}</time>{" "}
                {zoneShort(zone, new Date(day.sunrise))}
              </span>
            </Text>
          ) : null}
        </div>
      </VStack>
      <VStack spacing="sm">
        {before}
        {glance.fasting ? (
          <Module name="Fasting" {...(own ? { href: `${site.practices}/fasting` } : {})}>
            {glance.fasting}
          </Module>
        ) : null}
        {cards}
      </VStack>
      <Schedule open={scheduling} onClose={() => setScheduling(false)} city={city} now={now} />
    </VStack>
  );
}

/**
 * How far the day has run from the moment it is to the next: the page's meter, and at each end
 * the moment's name over its time on the city's clock.
 */
export function Span({
  from,
  to,
  zone,
  now,
}: {
  from: { event: PrayerEvent; at: string };
  to: { event: PrayerEvent; at: string };
  zone: string;
  now: Date;
}) {
  const whole = Math.max(1, Date.parse(to.at) - Date.parse(from.at));
  const run = Math.min(whole, Math.max(0, now.getTime() - Date.parse(from.at)));
  const end = (moment: { event: PrayerEvent; at: string }, alignment: "leading" | "trailing") => (
    <VStack alignment={alignment}>
      <Text font="label-sm" color="secondary">
        {PRAYER_LABELS[moment.event]}
      </Text>
      <Text font="caption">
        <time dateTime={moment.at}>{clockAt(moment.at, zone)}</time>
      </Text>
    </VStack>
  );
  return (
    <VStack spacing="xs">
      <Meter
        surface="page"
        label={`From ${PRAYER_LABELS[from.event]} to ${PRAYER_LABELS[to.event]}`}
        value={run}
        max={whole}
        spoken={`${PRAYER_LABELS[to.event]} in ${timeUntil(to.at, now)}`}
      />
      <HStack alignment="top">
        {end(from, "leading")}
        <Spacer />
        {end(to, "trailing")}
      </HStack>
    </VStack>
  );
}

/**
 * Where a practice stands, as the app's modules: a card headed by its name in small capitals, its
 * line beneath, the whole card the way in where it opens something: a page, or a sheet.
 */
export function Module({
  name,
  href,
  onClick,
  children,
}: {
  name: string;
  href?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  const body = (
    <VStack spacing="xs">
      <HStack>
        <Text font="caption" className="font-semibold uppercase">
          {name}
        </Text>
        <Spacer />
        {href || onClick ? <ChevronGlyph direction="right" color="tertiary" /> : null}
      </HStack>
      <Text color="primary">{children}</Text>
    </VStack>
  );
  if (href) return <CardLink href={href}>{body}</CardLink>;
  if (onClick)
    return (
      <CardLink as="button" type="button" onClick={onClick} className="text-start">
        {body}
      </CardLink>
    );
  return <Card>{body}</Card>;
}
