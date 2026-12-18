"use client";

import { Pill } from "@ws/ui";
import { untilWords } from "../../lib/communities/time";
import { useNow } from "../../lib/practices/use-now";

/**
 * The chip over a gathering's name saying how long until it meets (`untilWords`), outlined, apart
 * from the gathering's tags beneath, which are filled; Now, while it is under way, is the live
 * state, the accent with its dot. The words the server said until the page is in the browser,
 * then kept current, so a page left open still says Now once it starts; gone once it is over,
 * since the next one is a reload away.
 */
export function UntilPill({
  starts,
  ends,
  repeats,
  zone,
  said,
  live,
  size = "regular",
}: {
  /** Its start, and its end where it has one, as instants. */
  starts: string;
  ends: string | null;
  repeats: boolean;
  /** The community's clock, whose calendar counts the days. */
  zone: string | null;
  /** The words as the server rendered them, and whether it was under way then. */
  said: string;
  live: boolean;
  /** `small` beside a row's title, where the regular pill stood taller than the title's line. */
  size?: "regular" | "small";
}) {
  const now = useNow();
  if (!now)
    return (
      <Pill size={size} tone={live ? "live" : "outline"}>
        {said}
      </Pill>
    );
  // Over at its end, or at its start where it has none to be under way until.
  if (new Date(ends ?? starts).getTime() <= now.getTime()) return null;
  const at = new Date(starts);
  return (
    <Pill size={size} tone={at <= now ? "live" : "outline"}>
      {untilWords({ starts: at }, now, repeats, zone)}
    </Pill>
  );
}
