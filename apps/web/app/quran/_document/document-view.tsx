import type { Block } from "@ws/quran";
import { FootSteps } from "@ws/reader";
import { Shell, UI_COPY } from "@ws/ui";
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
import { DocumentNav, type DocumentStop } from "./document-nav";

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
 * whole run is one selection, and the steps to the neighbors stand at its foot, as a sura's do.
 * The text is the book's own, rendered from its blocks and set as the book's prose is, in the
 * reading measure.
 * The introduction and the appendices share it, and read as one run: the introduction leads into
 * Appendix 1.
 */
export function DocumentView({
  title,
  blocks,
  stops,
  focus,
}: {
  title: string;
  blocks: Array<Block & { position?: number }>;
  /** The whole run, for the name in the sheet's bar. */
  stops: DocumentStop[];
  /** The block a search result points at, brought into view. */
  focus?: number | undefined;
}) {
  const index = stops.findIndex((s) => s.selected);
  const here = stops[index];
  // The documents either side, named by their place, as the app's steps name them; the title is
  // read out with the step, since an appendix's runs long.
  const step = (stop: DocumentStop | undefined, over: string) =>
    stop
      ? {
          href: stop.href,
          over,
          name: stop.place,
          label: stop.title === stop.place ? undefined : stop.title,
        }
      : null;
  // The place leads the facts when it is not the name itself.
  const place = here && here.place !== title ? here.place : undefined;
  return (
    <div dir="ltr">
      <DocumentNav stops={stops} />
      <DocumentVisit number={here?.key.startsWith("appendix-") ? Number(here.key.slice(9)) : 0} />
      <DocumentCover
        docKey={here?.key ?? "introduction"}
        title={title}
        place={place}
        blocks={blocks}
      />
      <Shell width="reading" className="pt-md">
        {focus !== undefined ? <ScrollTo target={`block-${focus}`} /> : null}
        {/* What the bar's ring measures the reading by (`DocumentNav`). */}
        <div data-document-text>
          <DocumentBody blocks={blocks} />
        </div>
        <FootSteps
          label="Documents"
          previous={index > 0 ? step(stops[index - 1], UI_COPY.previous) : null}
          next={index >= 0 ? step(stops[index + 1], UI_COPY.next) : null}
        />
      </Shell>
    </div>
  );
}
