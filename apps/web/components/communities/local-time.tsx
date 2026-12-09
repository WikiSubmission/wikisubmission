"use client";

import { Text } from "@ws/ui";
import { useEffect, useState } from "react";
import { offsetAt } from "../../lib/communities/time";
import { timeOfDay } from "../../lib/format";

/**
 * A gathering online on the reader's own clock, in brackets under its times on the community's,
 * as an aside to them: "(9:30 AM to 11:30 AM your time)". It gives up the step its block keeps
 * between what it holds, so it sits against the line it restates. Nothing until the page is in
 * the browser, where the reader's clock is known, and nothing where the two clocks agree at its
 * start, since the times above already say it.
 */
export function LocalTime({
  starts,
  ends,
  zone,
}: {
  /** Its next start, and its end where it has one, as instants. */
  starts: string;
  ends: string | null;
  /** The community's zone, which the times above are on. */
  zone: string;
}) {
  const [here, setHere] = useState(false);
  useEffect(() => setHere(true), []);
  if (!here) return null;
  const at = new Date(starts);
  if (offsetAt(at, zone) === -at.getTimezoneOffset()) return null;
  return (
    <Text font="subhead" color="secondary" className="-mt-xs">
      ({ends ? `${timeOfDay(at)} to ${timeOfDay(new Date(ends))}` : timeOfDay(at)} your time)
    </Text>
  );
}
