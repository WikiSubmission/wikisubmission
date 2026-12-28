import { ASSISTANT } from "../../content/assistant.ts";
import { BOOKMARKS } from "../../content/bookmarks.ts";
import { DAILY } from "../../content/daily.ts";
import { HISTORY } from "../../content/history.ts";
import { type AppendixSummary, type ChapterSummary, DOCUMENTS, type ReaderRoute } from "./href.ts";
import type { Overlay } from "./params.ts";
import type { TabPlace } from "./tabs.ts";
import type { Work } from "./work.ts";

/*
 * What a page and a sheet are called, in one place: the sheet's bar, the tray's cards, a shared
 * link's title, the dock's capsule. A rename here is a rename everywhere. The work's own words
 * (a chapter's, a verse's) come from its `labels`.
 */

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** How the sheet names itself, and what a shared link is called. */
export const titleOf = (work: Work, place: TabPlace | undefined) => {
  switch (place?.kind) {
    case "chat":
      return ASSISTANT;
    case "chapter":
      return `${place.title}, ${work.labels.chapter} ${place.chapter}`;
    case "search":
      return place.query ? `Search: ${place.query}` : "Search";
    case "passages":
      return place.label;
    case "document":
      return place.title;
    case "chapters":
      return work.labels.chapters;
    default:
      return work.name;
  }
};

/** The name and caption the sheet's bar floats for a place. */
export const barOf = (
  work: Work,
  place: TabPlace | undefined,
): { title?: string; caption?: string } => {
  const { chapter, chapters, counted } = work.labels;
  switch (place?.kind) {
    case "chat":
      return { title: ASSISTANT };
    case "chapter":
      return { title: `${chapter} ${place.chapter}`, caption: place.title };
    case "search":
      return place.query
        ? {
            title: place.query,
            // A staged search's count comes in with its results, and the sheet says it there.
            ...(place.total === undefined
              ? {}
              : { caption: count(place.total, "result", "results") }),
          }
        : { title: "Search" };
    case "passages":
      return {
        title: place.label,
        caption: place.caption ?? count(place.count, "passage", "passages"),
      };
    case "document":
      return { title: place.title, ...(place.caption ? { caption: place.caption } : {}) };
    case "chapters":
      return { title: chapters, caption: count(place.count, ...counted) };
    default:
      return {};
  }
};

/** The lists a sheet's caption names a sura or an appendix from; outside the reader there are none. */
interface SheetLists {
  chapters?: readonly ChapterSummary[] | undefined;
  appendices?: readonly AppendixSummary[] | undefined;
}

/**
 * The name and caption a sheet over the page floats in its bar, in the reader and over any page
 * of the site alike. Every kind is named here, so a new kind is a type error until it is.
 */
export const sheetBarOf = (
  work: Work,
  o: Overlay,
  { chapters = [], appendices = [] }: SheetLists = {},
): { title: string; caption?: string | undefined } => {
  const sura = (n: number) => chapters.find((c) => c.number === n)?.title;
  switch (o.kind) {
    case "verse":
      return { title: `${work.labels.verse} ${o.chapter}:${o.verse}`, caption: sura(o.chapter) };
    case "root":
      return { title: `Root ${o.root}` };
    case "sura":
      return { title: `${work.labels.chapter} ${o.chapter}`, caption: sura(o.chapter) };
    case "document":
      return o.number === 0
        ? { title: DOCUMENTS.introduction }
        : {
            title: `Appendix ${o.number}`,
            caption: appendices.find((a) => a.number === o.number)?.title,
          };
    case "chat":
      return { title: ASSISTANT };
    case "bookmarks":
      return { title: BOOKMARKS };
    case "history":
      return { title: HISTORY };
  }
};

/**
 * What the bar holds for a page still on its way, from its address alone: the name and caption
 * that stand in it once the page is in, so the bar opens on them and they stay where they are as
 * the page arrives. A sura and a document are named as their sheets are, which is how their own
 * pickers name them. `row` says the page fills the bar's second row (a sura's modes), for the bar
 * to keep that row's room meanwhile. A search is named by its query, which the path does not
 * hold, so it waits for its page.
 */
export const barAheadOf = (
  work: Work,
  route: ReaderRoute | null,
  lists: SheetLists = {},
): { title?: string; caption?: string | undefined; row?: boolean } => {
  switch (route?.kind) {
    case "chapter":
      return { ...sheetBarOf(work, { kind: "sura", chapter: route.chapter }, lists), row: true };
    case "introduction":
      return sheetBarOf(work, { kind: "document", number: 0 }, lists);
    case "appendix":
      return sheetBarOf(work, { kind: "document", number: route.appendix }, lists);
    case "chapters":
      return {
        title: work.labels.chapters,
        ...(lists.chapters?.length
          ? { caption: count(lists.chapters.length, ...work.labels.counted) }
          : {}),
      };
    case "appendices":
      return {
        title: DOCUMENTS.appendices,
        ...(lists.appendices?.length ? { caption: `${lists.appendices.length} appendices` } : {}),
      };
    case "bookmarks":
      return { title: BOOKMARKS };
    case "history":
      return { title: HISTORY };
    case "daily":
      return { title: DAILY.title };
    default:
      return {};
  }
};
