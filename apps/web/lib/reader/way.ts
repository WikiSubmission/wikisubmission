import type { ReaderRoute } from "./href.ts";

/** The side a page comes in from as it takes another's place: the trailing one, or the leading. */
export type Way = "ahead" | "back";

/** A route's place in the run it belongs to (the suras, the documents), where it has one. */
const placeInRun = (route: ReaderRoute): { run: string; at: number } | null => {
  switch (route.kind) {
    case "chapter":
      return { run: "chapters", at: route.chapter };
    case "introduction":
      return { run: "documents", at: 0 };
    case "appendix":
      return { run: "documents", at: route.appendix };
    default:
      return null;
  }
};

/** How far under the front page a route is: the front page, a set, then a page of a set. */
const DEPTH: Record<ReaderRoute["kind"], number> = {
  index: 0,
  chapters: 1,
  appendices: 1,
  topics: 1,
  search: 1,
  bookmarks: 1,
  history: 1,
  daily: 1,
  chapter: 2,
  introduction: 2,
  appendix: 2,
  topic: 2,
};

/**
 * Which way a page comes in over the one before it. Two pages of one run turn as the book does,
 * whichever way the reader got there: an earlier sura comes from the leading side even when a
 * link to it was followed. Otherwise the browser's own list decides (`wentBack`, null where it
 * does not say), and without it a page nearer the front page than the last is a step back.
 */
export function wayOf(
  from: ReaderRoute | null,
  to: ReaderRoute | null,
  wentBack: boolean | null,
): Way {
  const a = from && placeInRun(from);
  const b = to && placeInRun(to);
  if (a && b && a.run === b.run && a.at !== b.at) return b.at < a.at ? "back" : "ahead";
  if (wentBack !== null) return wentBack ? "back" : "ahead";
  if (from && to && DEPTH[to.kind] < DEPTH[from.kind]) return "back";
  return "ahead";
}
