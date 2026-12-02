import { timeOfDay } from "../format.ts";

/** The next reset, in the reader's local clock, with a compact countdown. */
export function allowanceReset(iso: string, now: number, timeZone?: string) {
  const reset = new Date(iso);
  const minutes = Math.max(0, Math.floor((reset.getTime() - now) / 60_000));
  const hours = Math.floor(minutes / 60);
  const wait =
    reset.getTime() <= now
      ? "now"
      : minutes < 1
        ? "in <1m"
        : `in ${hours ? `${hours}h ` : ""}${minutes % 60}m`;
  const clock = timeOfDay(reset, { timeZoneName: "short", ...(timeZone ? { timeZone } : {}) });
  return `${wait}, ${clock}`;
}
