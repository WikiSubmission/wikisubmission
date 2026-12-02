import { hasVerse } from "@ws/quran";
import { raise, withStack } from "./href.ts";
import { type Overlay, quranQuery, settingsFrom, settingsParams } from "./params.ts";
import type { Work } from "./work.ts";

/**
 * A citation of a work's verse opens over its source page, carrying the link's reading settings.
 * Null for anything else, or where the work raises no verse's sheet.
 */
export function verseSheetHref(work: Work, target: URL, current: URL): string | null {
  if (target.origin !== current.origin || !work.overlays.has("verse")) return null;
  const route = work.routeOf(target.pathname);
  if (route?.kind !== "chapter") return null;
  // The verse is read as the sura's page reads it, so the sheet shows the verse the page would.
  const linked = quranQuery(target.searchParams);
  const verse = linked.verse;
  if (!verse || !hasVerse(route.chapter, verse)) return null;
  return over(current, target, { kind: "verse", chapter: route.chapter, verse });
}

/** The page beneath with a sheet raised over what is open, carrying the link's reading settings. */
function over(current: URL, target: URL, overlay: Overlay): string {
  const query = new URLSearchParams(current.search);
  settingsParams(settingsFrom(quranQuery(target.searchParams)), query);
  return (
    withStack(
      `${current.pathname}?${query}`,
      raise(quranQuery(current.searchParams).open ?? [], overlay),
    ) + current.hash
  );
}

/**
 * A search result opens over the page it was found on, read in context as the reader opens one: a
 * verse as its sura at the verse, the introduction or an appendix at the block found. A link that
 * names the sheet it opens (`open`, as a verse's About in a result's menu) raises that sheet
 * instead. Null for anything else, or a sheet the work does not raise.
 */
export function resultSheetHref(work: Work, target: URL, current: URL): string | null {
  if (target.origin !== current.origin) return null;
  const route = work.routeOf(target.pathname);
  const { verse, block, open } = quranQuery(target.searchParams);
  const named = open?.at(-1);
  if (route && named) return work.overlays.has(named.kind) ? over(current, target, named) : null;
  const overlay: Overlay | null =
    route?.kind === "chapter"
      ? verse && hasVerse(route.chapter, verse)
        ? { kind: "sura", chapter: route.chapter, verse }
        : { kind: "sura", chapter: route.chapter }
      : route?.kind === "introduction" || route?.kind === "appendix"
        ? {
            kind: "document",
            number: route.kind === "introduction" ? 0 : route.appendix,
            ...(block !== undefined ? { block } : {}),
          }
        : null;
  return overlay && work.overlays.has(overlay.kind) ? over(current, target, overlay) : null;
}
