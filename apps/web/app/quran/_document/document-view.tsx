import type { Block } from "@ws/quran";
import { Shell } from "@ws/ui";
import { DocumentBody } from "../../../components/document-body";
import { DocumentVisit } from "../../../components/history/visits";
import { DocumentCover } from "../../../components/reader/cover-heads";
import { ScrollTo } from "../../../components/reader/scroll-to";
import {
  type AppendixSummary,
  appendixHref,
  introductionHref,
  type ReaderState,
} from "../../../lib/reader/href";
import { DocumentNav, type Neighbor } from "./document-nav";
import type { DocumentStop } from "./document-picker";

/**
 * The run of documents behind the front page's Introduction and Appendices: the introduction, then
 * each appendix in order. `selected` is "introduction" or an appendix number.
 */
export function documentStops(
  state: ReaderState,
  appendices: AppendixSummary[],
  selected: "introduction" | number,
): DocumentStop[] {
  return [
    {
      key: "introduction",
      number: "i",
      title: "Introduction",
      place: "Introduction",
      href: introductionHref(state),
      selected: selected === "introduction",
    },
    ...appendices.map((a) => ({
      key: `appendix-${a.number}`,
      number: String(a.number),
      title: a.title,
      place: `Appendix ${a.number}`,
      href: appendixHref(state, a.number),
      selected: selected === a.number,
    })),
  ];
}

/**
 * A document from Learn more, read in the sheet. It opens on its cover as a sura does
 * (`DocumentCover`). Its sheet's menu offers the printed PDF (`DocumentMenu`); the
 * whole run as one selection and the steps to the neighbors sit above the dock, as a sura's do.
 * The text is the book's own, rendered from its blocks and set as the book's prose is, in the
 * reading measure.
 * The introduction and the appendices share it, and read as one run: the introduction leads into
 * Appendix 1.
 */
export function DocumentView({
  title,
  blocks,
  stops,
  previous,
  next,
  focus,
}: {
  title: string;
  blocks: Array<Block & { position?: number }>;
  /** The whole run, for the selector above the dock. */
  stops: DocumentStop[];
  previous?: Neighbor | undefined;
  next?: Neighbor | undefined;
  /** The block a search result points at, brought into view. */
  focus?: number | undefined;
}) {
  const here = stops.find((s) => s.selected);
  // The place leads the facts when it is not the name itself.
  const place = here && here.place !== title ? here.place : undefined;
  return (
    <div dir="ltr">
      <DocumentNav stops={stops} previous={previous} next={next} />
      <DocumentVisit number={here?.key.startsWith("appendix-") ? Number(here.key.slice(9)) : 0} />
      <DocumentCover
        docKey={here?.key ?? "introduction"}
        title={title}
        place={place}
        blocks={blocks}
      />
      <Shell width="reading" className="pt-md">
        {focus !== undefined ? <ScrollTo target={`block-${focus}`} /> : null}
        {/* What the dock's ring measures the reading by (`DocumentNav`). */}
        <div data-document-text>
          <DocumentBody blocks={blocks} />
        </div>
      </Shell>
    </div>
  );
}
