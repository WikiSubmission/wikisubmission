"use client";

import {
  AddGlyph,
  ClearButton,
  EditGlyph,
  FieldDialog,
  GlyphButton,
  HStack,
  Input,
  Option,
  OptionHeading,
  OptionList,
  Text,
  TextArea,
  UI_COPY,
} from "@ws/ui";
import { Fragment, type ReactNode, useState, useTransition } from "react";
import { SuggestField } from "../../../components/suggest-field";
import { tried } from "../../../lib/dashboard/refusals";
import type { Suggested } from "../../../lib/suggested";
import { useEditAccess } from "./edit-access";

/**
 * What a fact's dialog holds: words in a field, words with suggestions beneath, a moment on the
 * browser's clock (`datetime`, as a datetime-local field writes it, to the minute), or one choice
 * from a closed set.
 */
export type EditableKind =
  | { kind: "text" | "paragraph"; maxLength?: number | undefined; placeholder?: string | undefined }
  | { kind: "datetime" }
  | { kind: "date" }
  /** A time of day, as a time field writes it, HH:MM; empty where `optional`. */
  | { kind: "time"; optional?: boolean }
  | {
      kind: "suggest";
      placeholder?: string | undefined;
      /** The matches for what is typed, from the server or a list in hand. */
      suggest: (query: string) => Promise<Suggested[]>;
      /** Save waits until this holds of the value: a suggestion chosen, not words typed. */
      accepts?: ((value: string) => boolean) | undefined;
      /** Said beneath the field while the value is typed words that `accepts` refuses. */
      hint?: string | undefined;
    }
  | {
      kind: "choice";
      /**
       * In order; a `group` names the heading an option stands under (a region), drawn once
       * where it first differs from the option before, so grouped options come together.
       */
      options: ReadonlyArray<{
        value: string;
        label: string;
        /** A line beneath the label: where a community stands. */
        subtitle?: string | undefined;
        leading?: ReactNode;
        group?: string | undefined;
      }>;
    };

/**
 * The value of a fact that can be changed: shown as any other fact's, with an edit glyph at the
 * row's trailing end, whose target covers the row so a press anywhere on it (washed on hover)
 * opens the field dialog on one field, or on the choices as an option
 * list, as a sheet lists a choice, Save closed until it differs from what is saved. The dialog closes on a save; a failure keeps it open and says why.
 * `save` answers with what went wrong, or null. Without `editable` it is the value alone. One
 * place for every fact the dashboard edits, so a new one is a `kind` and a `save`.
 */
export function EditableFact({
  label,
  value,
  shown,
  editable: editableHere,
  field,
  save,
  missing = false,
}: {
  /** The fact's name, for the dialog's title and the glyph's label. */
  label: string;
  /** The value as saved, which the field opens on. */
  value: string;
  /** The value as the row shows it, where that differs (a label for a choice, a fallback name). */
  shown?: string | undefined;
  editable: boolean;
  field: EditableKind;
  save: (next: string) => Promise<string | null>;
  /** The record needs this and has it not yet: the value reads Required, in the danger ink. */
  missing?: boolean;
}) {
  // Read only where the viewer holds no grant for this part (`EditGate`).
  const access = useEditAccess();
  const editable = editableHere && access;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  // What the suggesting field shows, which differs from the draft once a suggestion is chosen.
  const [typed, setTyped] = useState(value);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Nothing given yet, whether the record needs it (Required) or not.
  const empty = missing || value.trim() === "";
  const begin = () => {
    setDraft(value);
    setTyped(shown ?? value);
    setWhy(null);
    setOpen(true);
  };
  const commit = () =>
    start(async () => {
      const next = draft.trim();
      const failed = await tried(save(next));
      setWhy(failed);
      if (!failed) setOpen(false);
    });
  return (
    <>
      {missing ? (
        <Text as="span" font="subhead" color="danger" className="min-w-0 truncate">
          Required
        </Text>
      ) : empty ? (
        <Text as="span" font="subhead" color="secondary" className="min-w-0 truncate">
          {shown ?? ""}
        </Text>
      ) : (
        <span className="min-w-0 truncate">{shown ?? value}</span>
      )}
      {editable ? (
        <>
          {/* Nothing given yet is given with a plus, as a value there is changed with the pencil. */}
          <GlyphButton
            aria-label={`${empty ? UI_COPY.add : UI_COPY.edit} ${label.toLowerCase()}`}
            className="records-edit ms-auto"
            onClick={begin}
          >
            {empty ? <AddGlyph /> : <EditGlyph />}
          </GlyphButton>
          <FieldDialog
            open={open}
            onClose={() => setOpen(false)}
            title={label}
            onSave={commit}
            canSave={
              draft.trim() !== value &&
              (field.kind !== "suggest" || (field.accepts?.(draft) ?? true))
            }
            busy={pending}
            error={why}
          >
            {field.kind === "choice" ? (
              <OptionList aria-label={label}>
                {field.options.map((o, i, all) => (
                  <Fragment key={o.value}>
                    {o.group && o.group !== all[i - 1]?.group ? (
                      <OptionHeading>{o.group}</OptionHeading>
                    ) : null}
                    <Option
                      title={o.label}
                      subtitle={o.subtitle}
                      leading={o.leading}
                      selected={draft === o.value}
                      disabled={pending}
                      onClick={() => setDraft(o.value)}
                    />
                  </Fragment>
                ))}
              </OptionList>
            ) : field.kind === "suggest" ? (
              <>
                <SuggestField
                  label={label}
                  value={draft}
                  shown={typed}
                  placeholder={field.placeholder}
                  disabled={pending}
                  suggest={field.suggest}
                  onChange={(next) => {
                    setDraft(next.value);
                    setTyped(next.shown);
                  }}
                />
                {field.hint &&
                draft !== value &&
                typed.trim().length > 2 &&
                !(field.accepts?.(draft) ?? true) ? (
                  <Text font="caption" color="secondary">
                    {field.hint}
                  </Text>
                ) : null}
              </>
            ) : field.kind === "paragraph" ? (
              <TextArea
                aria-label={label}
                data-autofocus
                value={draft}
                placeholder={field.placeholder}
                maxLength={field.maxLength}
                disabled={pending}
                onChange={(e) => setDraft(e.target.value)}
              />
            ) : field.kind === "datetime" ? (
              <Input
                aria-label={label}
                data-autofocus
                type="datetime-local"
                value={draft}
                disabled={pending}
                onChange={(e) => setDraft(e.target.value)}
              />
            ) : field.kind === "time" ? (
              <HStack spacing="xs">
                <Input
                  aria-label={label}
                  data-autofocus
                  type="time"
                  required={!field.optional}
                  value={draft}
                  disabled={pending}
                  onChange={(e) => setDraft(e.target.value)}
                />
                {/* An optional time can be taken back to none: a time field cannot be emptied
                    once set, as Safari's Reset puts back what it opened on. */}
                {field.optional ? (
                  <ClearButton
                    shown={Boolean(draft) && !pending}
                    aria-label={`No ${label.toLowerCase()}`}
                    onClick={() => setDraft("")}
                  />
                ) : null}
              </HStack>
            ) : field.kind === "date" ? (
              <Input
                aria-label={label}
                data-autofocus
                type="date"
                value={draft}
                disabled={pending}
                onChange={(e) => setDraft(e.target.value)}
              />
            ) : (
              <Input
                aria-label={label}
                data-autofocus
                value={draft}
                placeholder={field.placeholder}
                maxLength={field.maxLength}
                disabled={pending}
                onChange={(e) => setDraft(e.target.value)}
              />
            )}
          </FieldDialog>
        </>
      ) : null}
    </>
  );
}
