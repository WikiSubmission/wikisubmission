"use client";

import { useEffect, useState } from "react";
import { timeOfDay } from "../../../lib/format";

/**
 * A moment in the reader's own time zone, short: "Oct 8, 6:50 PM", the year only when not this one,
 * and with `date` the day alone, "Oct 8". `timeZone` names another zone, for the server's first draw.
 */
export const local = (iso: string, now: number, date = false, timeZone?: string) => {
  const d = new Date(iso);
  const zone = timeZone ? { timeZone } : {};
  const year = (t: Date) => t.toLocaleString("en-US", { year: "numeric", ...zone });
  const day: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    ...(year(d) === year(new Date(now)) ? {} : { year: "numeric" }),
    ...zone,
  };
  return date ? d.toLocaleString("en-US", day) : timeOfDay(d, day);
};

/** The same moment in full, in the reader's zone and naming it, for a timestamp's hover. */
const full = (iso: string, date: boolean) => {
  const day: Intl.DateTimeFormatOptions = {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  };
  return date
    ? new Date(iso).toLocaleString("en-US", day)
    : timeOfDay(new Date(iso), { ...day, timeZoneName: "short" });
};

/**
 * A timestamp, everywhere one is shown: the moment in the reader's own time zone, short ("Oct 8,
 * 6:50 PM", the year only when not this one; with `date`, "Oct 8"), and the whole of it, zone named,
 * on hover. The server knows no reader's zone, so the page arrives with the moment in UTC and the
 * reader's follows as soon as the browser has it. Nothing yet says `empty`.
 */
export function When({
  iso,
  date = false,
  empty = "Never",
}: {
  iso: string | null | undefined;
  date?: boolean;
  empty?: string;
}) {
  const [here, setHere] = useState(false);
  useEffect(() => setHere(true), []);
  if (!iso) return <>{empty}</>;
  return (
    <time dateTime={iso} title={here ? full(iso, date) : undefined} suppressHydrationWarning>
      {local(iso, Date.now(), date, here ? undefined : "UTC")}
    </time>
  );
}

/**
 * Two moments as one span, in the reader's own zone: "Nov 11, 5:36 PM to 9:25 PM" within a day, the
 * second's date said where it falls on another ("Nov 11, 5:36 PM to Nov 12, 2:10 AM"); one moment
 * where the two fall in the same minute. Each end names itself in full on hover, as `When` does.
 */
export function WhenSpan({ from, to }: { from: string; to: string }) {
  const [here, setHere] = useState(false);
  useEffect(() => setHere(true), []);
  // Within one minute the two read the same, so the span is one time.
  if (Math.floor(Date.parse(from) / 60_000) === Math.floor(Date.parse(to) / 60_000))
    return <When iso={from} />;
  const zone = here ? {} : { timeZone: "UTC" };
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", zone);
  const end =
    day(from) === day(to)
      ? timeOfDay(new Date(to), zone)
      : local(to, Date.now(), false, here ? undefined : "UTC");
  return (
    <span suppressHydrationWarning>
      <When iso={from} />
      {" to "}
      <time dateTime={to} title={here ? full(to, false) : undefined} suppressHydrationWarning>
        {end}
      </time>
    </span>
  );
}
