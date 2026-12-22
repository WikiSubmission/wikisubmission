"use client";

import { Button, FieldDialog, Input, Option, OptionList, PlusGlyph } from "@ws/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { SuggestField } from "../../../components/suggest-field";
import type { Suggested } from "../../../lib/suggested";
import { useEditAccess } from "./edit-access";

/**
 * Add a record by its name, and one choice where the record needs it from the start (a group's
 * platform): a pill, the small button with a plus beneath a group's list, or the primary button with a plus
 * at the trail's trailing end ("Add community"), that opens the field dialog,
 * and on a save goes to the new record's sheet. With `suggest` the field offers matches as it is
 * typed (a city from Google), and the one chosen travels as its value with the words shown. `add`
 * answers with where the record is, or what went wrong.
 */
function AddRecordControl({
  label,
  field,
  placeholder,
  note,
  choice,
  suggest,
  glyph = false,
  primary = false,
  add,
}: {
  /** The button's words: "Add a contact". */
  label: string;
  /** The field's name: "Name". */
  field: string;
  placeholder?: string;
  note?: string;
  /** Matches for what is typed, from the server or a list in hand. */
  suggest?: (query: string) => Promise<Suggested[]>;
  /** The small form, with the plus leading the label, for a group's action beneath its list. */
  glyph?: boolean;
  /** The primary button with a plus before the label, for the panel trail's trailing end. */
  primary?: boolean;
  /** A choice beneath the name, as an option list, with the one chosen at first. */
  choice?: {
    label: string;
    options: ReadonlyArray<{ value: string; label: string; leading?: ReactNode }>;
    initial: string;
  };
  /** The field's value (a suggestion's, or the words), the choice, and the words as shown. */
  add: (
    value: string,
    chosen: string,
    shown: string,
  ) => Promise<{ href: string } | { error: string }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [shown, setShown] = useState("");
  const [chosen, setChosen] = useState(choice?.initial ?? "");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const begin = () => {
    setDraft("");
    setShown("");
    setChosen(choice?.initial ?? "");
    setWhy(null);
    setOpen(true);
  };
  return (
    <>
      {glyph ? (
        <Button size="small" onClick={begin}>
          <PlusGlyph aria-hidden />
          {label}
        </Button>
      ) : primary ? (
        <Button variant="primary" onClick={begin}>
          <PlusGlyph aria-hidden />
          {label}
        </Button>
      ) : (
        <Button onClick={begin}>{label}</Button>
      )}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        note={note ?? (label.toLowerCase().endsWith(field.toLowerCase()) ? undefined : field)}
        canSave={(suggest ? shown : draft).trim().length > 0}
        busy={pending}
        error={why}
        saveLabel="Add"
        onSave={() =>
          start(async () => {
            const result = await add(draft, chosen, suggest ? shown : draft).catch(() => ({
              error: "Not added.",
            }));
            if ("error" in result) setWhy(result.error);
            else {
              setOpen(false);
              router.push(result.href, { scroll: false });
            }
          })
        }
      >
        {suggest ? (
          <SuggestField
            label={field}
            value={draft}
            shown={shown}
            placeholder={placeholder}
            disabled={pending}
            suggest={suggest}
            onChange={(next) => {
              setDraft(next.value);
              setShown(next.shown);
            }}
          />
        ) : (
          <Input
            aria-label={field}
            data-autofocus
            value={draft}
            placeholder={placeholder}
            disabled={pending}
            onChange={(e) => setDraft(e.target.value)}
          />
        )}
        {choice ? (
          <OptionList aria-label={choice.label}>
            {choice.options.map((o) => (
              <Option
                key={o.value}
                title={o.label}
                leading={o.leading}
                selected={chosen === o.value}
                disabled={pending}
                onClick={() => setChosen(o.value)}
              />
            ))}
          </OptionList>
        ) : null}
      </FieldDialog>
    </>
  );
}

/** Shown only where the viewer may edit this part (`EditGate`). */
export function AddRecord(props: Parameters<typeof AddRecordControl>[0]) {
  return useEditAccess() ? <AddRecordControl {...props} /> : null;
}
