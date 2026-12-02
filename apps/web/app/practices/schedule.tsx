"use client";

import { PRAYER_EVENTS, type PracticePlace } from "@ws/db/contract";
import { addCalendarDays, dateAt, prayerSchedule } from "@ws/practices";
import { Grid, HStack, List, Sheet, Spacer, Text, VStack } from "@ws/ui";
import { useMemo } from "react";
import { clockAt, dayLabel, PRAYER_LABELS, zoneGeneric } from "../../lib/practices";

/** How many days the schedule holds, from today, as the app's does. */
const LENGTH = 30;

/**
 * The next 30 days of prayers at the city, from today, as the app's Schedule holds them: a row a
 * day, the day named over its six times in a grid, today's name in the accent. The days are worked
 * out once as the sheet opens; a footnote says whose clock the times are on.
 */
export function Schedule({
  open,
  onClose,
  city,
  now,
}: {
  open: boolean;
  onClose: () => void;
  city: PracticePlace;
  now: Date;
}) {
  const today = dateAt(now, city.timeZone);
  const days = useMemo(
    () => (open ? prayerSchedule({ ...city, date: today, days: LENGTH }).days : []),
    [open, city, today],
  );
  const name = (date: string) =>
    date === today
      ? "Today"
      : date === addCalendarDays(today, 1)
        ? "Tomorrow"
        : dayLabel(date, { weekday: "long" });
  return (
    <Sheet open={open} onClose={onClose} title="Schedule" note={city.label}>
      <VStack spacing="sm">
        <List aria-label={`Prayers for the next ${LENGTH} days`}>
          {days.map((day) => (
            <VStack key={day.date} spacing="xs" padding="md">
              <HStack>
                <Text font="label" color={day.date === today ? "accent" : "primary"}>
                  {name(day.date)}
                </Text>
                <Spacer />
                <Text font="caption">{dayLabel(day.date, { month: "long", day: "numeric" })}</Text>
              </HStack>
              <Grid cols={3} base={2} spacing="xs">
                {PRAYER_EVENTS.map((event) => (
                  <HStack key={event} spacing="xs">
                    <Text font="caption">{PRAYER_LABELS[event]}</Text>
                    <Text font="subhead" color="primary">
                      <time dateTime={day.times[event] ?? undefined}>
                        {clockAt(day.times[event], city.timeZone)}
                      </time>
                    </Text>
                  </HStack>
                ))}
              </Grid>
            </VStack>
          ))}
        </List>
        <Text font="caption">
          Times are on {city.label}'s clock, {zoneGeneric(city.timeZone, now)}.
        </Text>
      </VStack>
    </Sheet>
  );
}
