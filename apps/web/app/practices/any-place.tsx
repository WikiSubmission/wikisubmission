"use client";

import type { PracticePlace } from "@ws/db/contract";
import { type QiblaMethod, qiblaFor } from "@ws/practices";
import { site } from "@ws/site";
import {
  Button,
  EmptyState,
  HStack,
  LocationGlyph,
  Pill,
  Sheet,
  Spacer,
  Text,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useMemo, useState, useTransition } from "react";
import { SuggestField } from "../../components/suggest-field";
import { ANY_PLACE, CITY_SEARCH_FAILED, NO_CITY, QIBLA } from "../../content/practices";
import {
  clockGap,
  placeClock,
  placeName,
  prayerDay,
  type ReaderCity,
  samePlace,
  standing,
} from "../../lib/practices";
import { suggestCities } from "../../lib/practices/actions";
import { follow } from "../../lib/practices/locate";
import { useNow } from "../../lib/practices/use-now";
import { Module, PrayerTimes, Span } from "./prayer-times";

const PATH = `${site.practices}/prayer-times`;

/** A place looked up by the words in the address (`?q=Cairo`), and what was found for them. */
export interface Lookup {
  q: string;
  found: { place: PracticePlace } | { error: string } | null;
}

/**
 * Any place, the last card under the reader's own times, as the app's magnifier is: it opens a
 * sheet hung from the top, as a field's sheet is, with a field that suggests cities as they are
 * typed (a suggestion chosen, or Enter, looks it up) and, until a look-up, one line saying what it
 * is for. The place found is told as the reader's own day is (`PlaceDay`). The look-up lives in
 * the address (`?q=`), so it can be shared and opens the sheet; closing it clears the address and
 * the field. Nothing is kept unless the reader asks, at the foot, where the place is not their
 * city already.
 */
export function AnyPlace({
  lookup,
  city,
  qibla,
  choose,
  card = true,
}: {
  /** False where no city is kept yet: the sheet alone, for a look-up that came in the address. */
  card?: boolean;
  lookup: Lookup | null;
  city: ReaderCity | null;
  /** The prayer direction's method the reader picked, as the Prayer direction sheet reads it. */
  qibla: QiblaMethod | null;
  /** Keeps a place as the reader's city; a message when it could not. */
  choose: (place: PracticePlace) => Promise<string | null>;
}) {
  const router = useRouter();
  const now = useNow();
  const q = lookup?.q ?? "";
  const [open, setOpen] = useState(Boolean(q));
  const [value, setValue] = useState("");
  const [shown, setShown] = useState(q);
  const [kept, setKept] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [looking, startLooking] = useTransition();
  const [keeping, startKeeping] = useTransition();
  const found = lookup?.found ?? null;
  const place = found && "place" in found ? found.place : null;
  const look = (words: string) => {
    const text = words.trim();
    if (text.length < 2) return;
    setWhy(null);
    startLooking(() => router.replace(`${PATH}?q=${encodeURIComponent(text)}`, { scroll: false }));
  };
  const close = () => {
    setOpen(false);
    setValue("");
    setShown("");
    setWhy(null);
    if (q) router.replace(PATH, { scroll: false });
  };
  const keep = (p: PracticePlace) =>
    startKeeping(async () => {
      const failed = await choose(p);
      setWhy(failed);
      setKept(failed ? null : p.label);
      // A place chosen by name stops the city following the device, as the city dialog's does.
      if (!failed) follow(null);
    });
  return (
    <>
      {card ? (
        <Module name={ANY_PLACE.title} onClick={() => setOpen(true)}>
          {ANY_PLACE.card}
        </Module>
      ) : null}
      <Sheet open={open} onClose={close} title={ANY_PLACE.title} anchor="top">
        <VStack spacing="lg">
          <form
            className="w-full"
            onSubmit={(e) => {
              e.preventDefault();
              look(shown);
            }}
          >
            {/* Never disabled while a look-up runs: a disabled field lets go of the focus. */}
            <SuggestField
              label={ANY_PLACE.field}
              value={value}
              shown={shown}
              placeholder={ANY_PLACE.placeholder}
              suggest={suggestCities}
              chips
              glyph={<LocationGlyph aria-hidden />}
              onChange={(next) => {
                setValue(next.value);
                setShown(next.shown);
                // A suggestion chosen looks it up at once; typing waits for Enter.
                if (next.value && next.value !== next.shown) look(next.shown);
              }}
            />
          </form>
          {looking ? (
            <VStack alignment="center">
              <ThinkingStar size="large" label={ANY_PLACE.looking} />
            </VStack>
          ) : !q ? (
            <Text font="subhead">{ANY_PLACE.empty}</Text>
          ) : !place ? (
            <EmptyState>
              {!found || !("error" in found)
                ? CITY_SEARCH_FAILED
                : found.error === NO_CITY
                  ? ANY_PLACE.unfound(q)
                  : found.error}
            </EmptyState>
          ) : now ? (
            <PlaceDay
              place={place}
              city={city}
              qibla={qibla}
              now={now}
              foot={
                <VStack spacing="xs" alignment="leading">
                  {samePlace(place, city) ? (
                    <Pill size="small">{ANY_PLACE.yours.toUpperCase()}</Pill>
                  ) : (
                    <Button
                      size="small"
                      disabled={keeping || kept === place.label}
                      onClick={() => keep(place)}
                    >
                      {kept === place.label ? ANY_PLACE.kept : ANY_PLACE.use}
                    </Button>
                  )}
                  {why ? (
                    <Text font="caption" color="danger" role="status">
                      {why}
                    </Text>
                  ) : null}
                </VStack>
              }
            />
          ) : null}
        </VStack>
      </Sheet>
    </>
  );
}

/**
 * A place's day, told as the reader's own is: at the head the city at the heading role with where
 * it lies beneath, its clock now with the zone named and how that stands to the reader's (their
 * kept city's clock, else this browser's; left off where it is their city), then where the day stands there in the page's own
 * sentence and the span to the next moment. Then its prayers on its clock, worked out as the
 * reader's are (the afternoon at the midpoint if chosen), its prayer direction by the reader's
 * method as one quiet row beneath them, and the foot. The app tells a place the same way.
 */
function PlaceDay({
  place,
  city,
  qibla,
  now,
  foot,
}: {
  place: PracticePlace;
  city: ReaderCity | null;
  qibla: QiblaMethod | null;
  now: Date;
  foot: ReactNode;
}) {
  const minute = Math.floor(now.getTime() / 60000);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the day is read again each minute, not each second.
  const day = useMemo(() => prayerDay(place, now), [place, minute]);
  const line = standing(day, now);
  const name = placeName(place.label);
  const zone = place.timeZone;
  const yours = city?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const reader = useMemo(() => ({ ...place, midpoint: city?.midpoint === true }), [place, city]);
  return (
    <VStack spacing="lg">
      <VStack spacing="md">
        <VStack spacing="xs">
          <div>
            <Text as="h3" font="heading">
              {name.city}
            </Text>
            {name.region ? (
              <Text font="subhead" color="secondary">
                {name.region}
              </Text>
            ) : null}
          </div>
          {/* How the clock stands to the reader's is left off where the place is their city. */}
          <Text font="subhead" color="tertiary">
            {placeClock(zone, now)}
            {samePlace(place, city) ? null : ` · ${clockGap(zone, yours, now)}`}
          </Text>
        </VStack>
        {line ? (
          <Text font="label" color="primary">
            {line.lead}{" "}
            <Text as="span" font="label" color="secondary">
              {line.rest}
            </Text>
          </Text>
        ) : null}
        {day.current && day.upcoming ? (
          <Span from={day.current} to={day.upcoming} zone={zone} now={now} />
        ) : null}
      </VStack>
      <PrayerTimes
        city={reader}
        now={now}
        own={false}
        place={
          <HStack>
            <Text font="caption">{QIBLA.title}</Text>
            <Spacer />
            <Text font="caption" className="tabular-nums">
              {QIBLA.short(qiblaFor(place, qibla))}
            </Text>
          </HStack>
        }
      />
      {foot}
    </VStack>
  );
}
