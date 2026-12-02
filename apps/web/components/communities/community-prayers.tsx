"use client";

import { Disclosure, HStack, Pill, Text, VStack } from "@ws/ui";
import { useMemo } from "react";
import { COMMUNITY_PRAYERS } from "../../content/communities";
import { PRAYER_LABELS, prayerDay, zoneShort } from "../../lib/practices";
import { useNow } from "../../lib/practices/use-now";
import { Branches } from "./branches";

/** A time on a zone's clock to the minute, "5:00 AM": the minutes always said, for precision. */
const exact = (at: Date, zone: string) =>
  new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }).format(
    at,
  );

/**
 * One prayer as a row of the tree: its name leading in the first ink and its time to the minute at
 * the row's end in the second, so the times stand in a column; the one whose time it is in the
 * accent, with Now beside its name.
 */
function Time({
  name,
  at,
  zone,
  live,
}: {
  name: string;
  at: string | null;
  zone: string;
  live: boolean;
}) {
  return (
    <div
      className="flex items-baseline justify-between gap-md"
      aria-current={live ? "time" : undefined}
    >
      <HStack spacing="xs">
        <Text as="span" color={live ? "accent" : "primary"} className="font-medium">
          {name}
        </Text>
        {live ? (
          <Pill tone="wash" size="small">
            {COMMUNITY_PRAYERS.now}
          </Pill>
        ) : null}
      </HStack>
      <Text as="span" color={live ? "accent" : "secondary"} className="tabular-nums">
        <time dateTime={at ?? undefined}>{at ? exact(new Date(at), zone) : "Unavailable"}</time>
      </Text>
    </div>
  );
}

/**
 * The day's prayer times where a community gathers, a section of its page set apart by a hairline
 * under its own folding title, worked out on the reader's device from its place and its clock
 * (`prayerDay`, as Practices works them out): the prayers hung from the title on the page's tree
 * (`Branches`, compact), a row each, its name leading and its time to the minute at the row's end,
 * the one whose time it is in the accent with Now beside it, the column held to the status width.
 * Beneath it, as a footnote, the place again by its city and its state's code, and its time now on
 * its own clock with the clock's short name: "Los Angeles, CA · 12:21 PM PST". Drawn once the page
 * is in the browser, so the clock never disagrees with the server's.
 */
export function CommunityPrayers({
  place,
  latitude,
  longitude,
  timeZone,
}: {
  /** The place as the footnote names it: "Los Angeles, CA". */
  place: string;
  latitude: number;
  longitude: number;
  timeZone: string;
}) {
  const now = useNow();
  const minute = now ? Math.floor(now.getTime() / 60000) : 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the day is read again each minute, not each second.
  const day = useMemo(
    () => (now ? prayerDay({ latitude, longitude, timeZone }, now) : null),
    [latitude, longitude, timeZone, minute],
  );
  if (!now || !day) return null;
  const current = day.current?.event;
  return (
    // Folded at first, as Help with this listing is, so the listing leads.
    <Disclosure
      heading="h2"
      className="border-t border-hairline-1 pt-xl"
      summary={COMMUNITY_PRAYERS.title}
    >
      <VStack spacing="sm" width="status" className="pt-md">
        <Branches compact>
          {day.rows.map((r) => (
            <Time
              key={r.event}
              name={PRAYER_LABELS[r.event]}
              at={r.at}
              zone={timeZone}
              live={r.event === current}
            />
          ))}
        </Branches>
        <Text font="caption" color="secondary">
          {`${place} · ${exact(now, timeZone)} ${zoneShort(timeZone, now)}`}
        </Text>
      </VStack>
    </Disclosure>
  );
}
