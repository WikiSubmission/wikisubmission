"use client";

import { DockAccessory, DockStepper } from "@ws/reader";
import { useReadThrough } from "../../../lib/reader/read-through";
import { DocumentPicker, type DocumentStop } from "./document-picker";

export interface Neighbor {
  href: string;
  label: string;
}

/**
 * The documents' navigation above the dock, as a sura keeps its steps: the open document
 * as one selection between steps to its neighbors. The steps are links, so the reader's frame
 * keeps them in the sheet as it does every link. The slot is the dock's, so the row shows while
 * the dock is closed and nothing is raised over the page, and goes while it is.
 */
export function DocumentNav({
  stops,
  previous,
  next,
}: {
  stops: DocumentStop[];
  previous?: Neighbor | undefined;
  next?: Neighbor | undefined;
}) {
  const progress = useReadThrough(documentText);
  return (
    <DockAccessory>
      <DockStepper
        label="Documents"
        previousHref={previous?.href}
        nextHref={next?.href}
        previousLabel={previous?.label ?? "Previous"}
        nextLabel={next?.label ?? "Next"}
      >
        <DocumentPicker stops={stops} progress={progress} />
      </DockStepper>
    </DockAccessory>
  );
}

/** The document's text, as the page and the reader's sheet both mark it. */
const documentText = () => document.querySelector("[data-document-text]");
