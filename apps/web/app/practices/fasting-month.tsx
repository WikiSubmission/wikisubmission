"use client";

import type { PracticePlace } from "@ws/db/contract";
import { dateAt, fastingMonth } from "@ws/practices";
import { Fact, Facts, Lede, Table, TableRow, Text, VStack } from "@ws/ui";
import { type ReactNode, useMemo } from "react";
import {
  clockAt,
  dayLabel,
  fastingNow,
  fastLength,
  timeUntil,
  WITH_YEAR,
  waitBetween,
  zoneNote,
} from "../../lib/practices";

const SHORT: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };

/**
 * The month of fasting at the city, the one under way or the next: where today stands (how many
 * days until it begins, or which fast it is and when it begins or breaks), the first and last
 * fasts and the Night of Destiny, then every day from dawn to sunset with today chosen.
 */
export function FastingMonthView({
  city,
  now,
  place,
}: {
  city: PracticePlace;
  now: Date;
  /** A line close beneath the month's note: which city the times are for, and changing it. */
  place?: ReactNode;
}) {
  const zone = city.timeZone;
  const today = dateAt(now, zone);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the month is found again each day, not each second.
  const month = useMemo(() => fastingMonth(city, now), [city, today]);
  if (!month) return <Text>The month of fasting cannot be worked out for this city's dates.</Text>;
  const state = fastingNow(month, zone, now);
  const note = zoneNote(zone, month.first);
  const [title, line] =
    state.kind === "before"
      ? [
          state.days === 1
            ? "Fasting begins tomorrow"
            : `Fasting begins in ${waitBetween(today, month.first)}`,
          null,
        ]
      : state.kind === "fasting"
        ? [
            `Day ${state.day} of ${state.of}`,
            state.phase === "before-dawn" && state.today.dawn
              ? `The fast begins at dawn, ${clockAt(state.today.dawn, zone)}, in ${timeUntil(state.today.dawn, now)}.`
              : state.today.sunset
                ? `The fast breaks at sunset, ${clockAt(state.today.sunset, zone)}, in ${timeUntil(state.today.sunset, now)}.`
                : "The fast holds until sunset.",
          ]
        : [
            `Day ${state.day} of ${state.of}`,
            state.tomorrow?.dawn
              ? `Today's fast is complete. Tomorrow's begins at dawn, ${clockAt(state.tomorrow.dawn, zone)}.`
              : "The last fast is complete.",
          ];
  return (
    <VStack spacing="lg">
      <VStack spacing="xs">
        <Text as="h2" font="title">
          {title}
        </Text>
        {line ? <Lede>{line}</Lede> : null}
      </VStack>
      <Facts label="The month of fasting">
        <Fact name="First fast">{dayLabel(month.first, WITH_YEAR)}</Fact>
        <Fact name="Last fast">{dayLabel(month.last, WITH_YEAR)}</Fact>
        <Fact name="Night of Destiny">
          {dayLabel(month.nightOfDestiny, WITH_YEAR)}, from sunset
        </Fact>
      </Facts>
      <VStack spacing="sm">
        <Table
          label="Each day of the month of fasting"
          columns={[
            { key: "day", header: "Day", kind: "mono", alignment: "leading", wide: true },
            { key: "date", header: "Date", kind: "primary", name: true },
            { key: "dawn", header: "Dawn", kind: "mono" },
            { key: "sunset", header: "Sunset", kind: "mono" },
            { key: "length", header: "Length", kind: "mono", wide: true },
          ]}
        >
          {month.days.map((day, i) => (
            <TableRow
              key={day.date}
              selected={day.date === today}
              cells={{
                day: i + 1,
                date: dayLabel(day.date, SHORT),
                dawn: clockAt(day.dawn, zone),
                sunset: clockAt(day.sunset, zone),
                length: fastLength(day) ?? "Unavailable",
              }}
            />
          ))}
        </Table>
        <div>
          <Text font="caption">
            The fast holds from dawn to sunset. The month begins and ends with the new moon,
            measured against the city's sunset.
            {note ? ` Times are on the city's clock, ${note}.` : null}
          </Text>
          {place}
        </div>
      </VStack>
    </VStack>
  );
}
