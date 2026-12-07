"use client";

import type { PracticePlace } from "@ws/db/contract";
import { site } from "@ws/site";
import {
  Button,
  CheckSeal,
  EditGlyph,
  EmptyState,
  Fact,
  Facts,
  GlyphButton,
  GlyphLink,
  HStack,
  RefreshButton,
  Text,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CityDialog } from "../../../../components/practices/city-dialog";
import { NO_CITY_YET } from "../../../../content/practices";
import { deviceClock, practicesGlance } from "../../../../lib/practices";
import { useCity } from "../../../../lib/practices/use-city";

/** How often the glance is read again while the overview is open, so its counts stay true. */
const EVERY_MS = 60_000;

/**
 * The practices at a glance, for the city the account keeps, which the Practices pages read too:
 * the city with its edit glyph, its time now, then the prayer as the app's head says it ("It's
 * noon. Afternoon in 2h 5m.") and where the month of fasting stands, each a row that opens its view. The glance is
 * read again each minute, and a footnote says when, with a refresh that shows once the reading has
 * stood. Last, Notifications: where they stand, the pencil opening them as City's does, on or
 * off. Without a city, the cutout that asks for one.
 */
export function PracticesSummary({
  initial,
  notifications,
}: {
  initial: PracticePlace | null;
  /** Where the account's notifications stand, in a line, and their settings on the Account page. */
  notifications: { href: string; summary: string; on: boolean };
}) {
  const router = useRouter();
  const { city, choose, remove } = useCity({ initial, signedIn: true });
  const [open, setOpen] = useState(false);
  // The first glance is read as the page renders, so its rows arrive with it rather than after
  // hydration; the effect below reads it again in the browser and each minute after.
  const [glance, setGlance] = useState<ReturnType<typeof practicesGlance> | null>(() =>
    city ? practicesGlance(city, new Date()) : null,
  );
  useEffect(() => {
    if (!city) return setGlance(null);
    const read = () => setGlance(practicesGlance(city, new Date()));
    read();
    const timer = setInterval(read, EVERY_MS);
    const visible = () => {
      if (document.visibilityState === "visible") read();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [city]);
  const dialog = (
    <CityDialog
      open={open}
      onClose={() => setOpen(false)}
      city={city}
      signedIn
      onChoose={choose}
      onRemove={remove}
    />
  );
  if (!city)
    return (
      <>
        <EmptyState action={<Button onClick={() => setOpen(true)}>{NO_CITY_YET.action}</Button>}>
          {NO_CITY_YET.line}
        </EmptyState>
        {dialog}
      </>
    );
  return (
    <VStack spacing="xs">
      <Facts label="Practices">
        <Fact name="City">
          <span className="min-w-0">{city.label}</span>
          <GlyphButton
            aria-label="Change city"
            className="records-edit ms-auto"
            onClick={() => setOpen(true)}
          >
            <EditGlyph />
          </GlyphButton>
        </Fact>
        {/* The server reads the same moment a breath earlier, so a minute may turn between the
            two; the browser's reading stands. */}
        {glance ? (
          <Fact name="Time">
            <span suppressHydrationWarning>{glance.time}</span>
          </Fact>
        ) : null}
        {glance?.prayer ? (
          <Fact name="Prayer" href={`${site.practices}/prayer-times`}>
            <span suppressHydrationWarning>{glance.prayer}</span>
          </Fact>
        ) : null}
        {glance?.fasting ? (
          <Fact name="Fasting" href={`${site.practices}/fasting`}>
            <span suppressHydrationWarning>{glance.fasting}</span>
          </Fact>
        ) : null}
        <Fact name="Notifications">
          <HStack spacing="xs" className="min-w-0">
            {notifications.on ? <CheckSeal /> : null}
            <span className="min-w-0">{notifications.summary}</span>
          </HStack>
          {/* The row is the way in, as City is: the pencil's target covers it. */}
          <GlyphLink
            href={notifications.href}
            aria-label="Change notifications"
            className="records-edit ms-auto"
          >
            <EditGlyph />
          </GlyphLink>
        </Fact>
      </Facts>
      <HStack spacing="xs">
        {glance ? (
          <Text font="caption">
            Updated{" "}
            <time dateTime={glance.at.toISOString()} suppressHydrationWarning>
              {deviceClock.format(glance.at)}
            </time>
            <RefreshButton
              onRefresh={() => {
                setGlance(practicesGlance(city, new Date()));
                router.refresh();
              }}
            />
          </Text>
        ) : null}
      </HStack>
      {dialog}
    </VStack>
  );
}
