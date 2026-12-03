"use client";

import { SheetTitlePicker } from "@ws/reader";
import { Option, OptionList } from "@ws/ui";
import { DOCUMENTS } from "../../../content/quran";
import { useReadThrough } from "../../../lib/reader/read-through";

export interface DocumentStop {
  key: string;
  /** The margin figure: "i" for the introduction, the appendix number otherwise. */
  number: string;
  /** The document's name: "Introduction", "The Myth of Intercession". */
  title: string;
  /** Where it sits in the run: "Introduction", "Appendix 8". */
  place: string;
  href: string;
  selected: boolean;
}

/**
 * The document's name in the sheet's bar, as a sura's is: its place ("Appendix 8") with a
 * chevron, and beneath it a ring of how far through the document the reader is after its name and
 * the share read ("The Myth of Intercession · 40%"). A press opens the whole run, the introduction
 * and every appendix by name, with the open one checked; the rows are links, so the reader's frame
 * keeps them in the sheet.
 */
export function DocumentNav({ stops }: { stops: DocumentStop[] }) {
  const progress = useReadThrough(documentText);
  const here = stops.find((s) => s.selected);
  if (!here) return null;
  const read = `${Math.round(progress * 100)}%`;
  // The introduction's place is its name, so its line says the share alone.
  const caption = here.place === here.title ? `${read} read` : `${here.title} · ${read}`;
  return (
    <SheetTitlePicker
      title={here.place}
      caption={caption}
      progress={progress}
      progressLabel={`${read} read`}
      label={`${here.place}, ${here.title}, ${read} read. Choose a document`}
      menuLabel={DOCUMENTS.documents}
    >
      {(close) => (
        <OptionList>
          {stops.map((s) => (
            <Option
              key={s.key}
              as="a"
              leading={s.number}
              title={s.title}
              selected={s.selected}
              href={s.href}
              onClick={close}
            />
          ))}
        </OptionList>
      )}
    </SheetTitlePicker>
  );
}

/** The document's text, as the page and the reader's sheet both mark it. */
const documentText = () => document.querySelector("[data-document-text]");
