"use client";

import { type FormEvent, type ReactNode, useId } from "react";
import { Button } from "./button.tsx";
import { cn } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { AlertGlyph } from "./icons.tsx";
import { Sheet } from "./sheet.tsx";

export interface FieldDialogProps {
  open: boolean;
  /** Asked to close, by Cancel, Escape or the scrim. Leave `open` true to refuse, as mid-save. */
  onClose: () => void;
  /** What is being changed: "Name". */
  title: ReactNode;
  /** One line beneath the title saying what the change affects, if that is not plain. */
  note?: ReactNode;
  /**
   * The one field, marked `data-autofocus` so it takes the focus as the dialog opens. Left out,
   * the dialog is a question: the note says what will happen and the buttons answer it.
   */
  children?: ReactNode;
  /** Save was pressed, or Enter in the field. */
  onSave: () => void;
  /** Save is closed until the value differs from what is saved. A question is always answerable. */
  canSave?: boolean;
  /** The action cannot be undone (remove, delete): the button takes the danger register. */
  destructive?: boolean;
  /** A save is on its way: both buttons close and the field holds. */
  busy?: boolean;
  /**
   * Why the last save failed, shown above the buttons until the next try: the danger ink on its
   * own wash with an alert glyph, as a danger Pill marks an exception, never a bare red line.
   */
  error?: ReactNode;
  saveLabel?: ReactNode;
  /**
   * The way out, where it is not Cancel: Back, for a step inside the dialog that returns to the
   * one before it. Escape and the scrim ask the same as it does, through `onClose`.
   */
  cancelLabel?: ReactNode;
  /**
   * The value can be taken away altogether: Remove stands at the leading end of the foot, in the
   * danger register. It should ask before it acts, as a second dialog with no field.
   */
  onRemove?: (() => void) | undefined;
}

/**
 * One value changed, or one question answered, in a small card in the middle of the screen: the
 * title names it, the field sits close beneath with no dismiss button above (Cancel, Escape and
 * the scrim are the ways out), and Cancel and Save stand at the foot, Save in the accent and
 * closed until the words differ from what is saved. Enter in the field saves. A save that fails
 * says why above the buttons, on the danger wash, and keeps the words to try again. A value that
 * can be taken away has Remove at the leading end of the foot. For a value typed and read over,
 * where a switch would be wrong and a page too much: a name, a title, a number. Without a field
 * it asks before an act that cannot be undone, the note saying what will happen and the button
 * in the danger register.
 */
export function FieldDialog({
  open,
  onClose,
  title,
  note,
  children,
  onSave,
  canSave = true,
  destructive = false,
  busy = false,
  error,
  saveLabel = UI_COPY.save,
  cancelLabel = UI_COPY.cancel,
  onRemove,
}: FieldDialogProps) {
  const form = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (canSave && !busy) onSave();
  };
  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={title}
      note={note}
      anchor="center"
      dismiss="none"
      footer={
        <>
          {onRemove ? (
            <Button destructive disabled={busy} onClick={onRemove} className="me-auto">
              {UI_COPY.remove}
            </Button>
          ) : null}
          <Button disabled={busy} onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            form={form}
            variant={destructive ? "bordered" : "primary"}
            destructive={destructive}
            disabled={!canSave || busy}
          >
            {saveLabel}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={submit} className="flex flex-col gap-sm">
        {children}
        {/* Kept mounted, only its words changing, so a screen reader hears the error when it arrives;
            empty, it is out of the flow and adds no gap. */}
        <p
          className={cn(
            "text-subhead flex items-center gap-xs rounded-control bg-danger-wash px-sm py-xs text-danger",
            !error && "sr-only",
          )}
          aria-live="polite"
        >
          {error ? <AlertGlyph aria-hidden className="shrink-0" /> : null}
          {error ?? ""}
        </p>
      </form>
    </Sheet>
  );
}
