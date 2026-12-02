"use client";

import { AddGlyph, EditGlyph, FieldDialog, GlyphButton, Text, TextArea, UI_COPY } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { tried } from "../../../lib/dashboard/refusals";
import { useEditAccess } from "./edit-access";

/**
 * The words of a stored field, whole, in their own script and direction, as a fact's value: a
 * verse, a footnote, a title. Where they may be changed, the edit glyph (its target the whole
 * row, as `EditableFact`'s) opens a dialog of the words in a field, Save closed until they differ;
 * a save reads the page again, and a refusal keeps the dialog open and says why. Nothing written
 * yet reads None. `save` answers with what went wrong, or null.
 */
export function DataText({
  label,
  value,
  dir,
  lang,
  editable: editableHere,
  save,
}: {
  /** The field's name, for the dialog's title and the glyph's label. */
  label: string;
  value: string;
  dir: "ltr" | "rtl" | "auto";
  lang: string;
  editable: boolean;
  save: (next: string) => Promise<string | null>;
}) {
  // Read only where the viewer holds no grant for this part (`EditGate`).
  const access = useEditAccess();
  const editable = editableHere && access;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const commit = () =>
    start(async () => {
      const failed = await tried(save(draft.trim()));
      setWhy(failed);
      if (failed) return;
      setOpen(false);
      router.refresh();
    });
  return (
    <>
      {value ? (
        <span dir={dir} lang={lang} className="min-w-0 flex-1 whitespace-pre-line text-pretty">
          {value}
        </span>
      ) : (
        <Text as="span" font="subhead" color="secondary" className="flex-1">
          None
        </Text>
      )}
      {editable ? (
        <>
          <GlyphButton
            aria-label={`${value ? UI_COPY.edit : UI_COPY.add} ${label.toLowerCase()}`}
            className="records-edit ms-sm shrink-0 self-start"
            onClick={() => {
              setDraft(value);
              setWhy(null);
              setOpen(true);
            }}
          >
            {value ? <EditGlyph /> : <AddGlyph />}
          </GlyphButton>
          <FieldDialog
            open={open}
            onClose={() => setOpen(false)}
            title={label}
            onSave={commit}
            canSave={draft.trim() !== value}
            busy={pending}
            error={why}
          >
            <TextArea
              aria-label={label}
              data-autofocus
              dir={dir}
              lang={lang}
              value={draft}
              disabled={pending}
              onChange={(e) => setDraft(e.target.value)}
            />
          </FieldDialog>
        </>
      ) : null}
    </>
  );
}
