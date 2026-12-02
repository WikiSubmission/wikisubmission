"use client";

import { DockProgress } from "@ws/reader";
import { Option, OptionList, PickerButton, Sheet } from "@ws/ui";
import { useState } from "react";
import { DOCUMENTS } from "../../../content/quran";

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
 * The open document as one selection above the dock, as the sura's selector reads "Sura 8": its
 * place alone ("Appendix 2", "Introduction"), since the dock's status beneath carries the name.
 * A tap opens the whole run, the introduction and every appendix by name, with the open one
 * checked. Choosing one follows its link, which the reader's frame keeps in the sheet, and closes
 * the list. Its ring says how far through the document the reader is, as the sura's says the verse.
 */
export function DocumentPicker({ stops, progress }: { stops: DocumentStop[]; progress: number }) {
  const [open, setOpen] = useState(false);
  const here = stops.find((s) => s.selected);
  return (
    <>
      <PickerButton
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        aria-label={
          here
            ? `${here.place}, ${here.title}, ${Math.round(progress * 100)}% read. Choose a document`
            : undefined
        }
      >
        <DockProgress progress={progress} label={`${Math.round(progress * 100)}% read`} />
        {here?.place}
      </PickerButton>
      <Sheet open={open} onClose={() => setOpen(false)} title={DOCUMENTS.documents}>
        <OptionList>
          {stops.map((s) => (
            <Option
              key={s.key}
              as="a"
              leading={s.number}
              title={s.title}
              selected={s.selected}
              href={s.href}
              onClick={() => setOpen(false)}
            />
          ))}
        </OptionList>
      </Sheet>
    </>
  );
}
