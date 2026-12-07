"use client";

import { Button, FieldDialog, TextArea } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { requestWriterJob } from "./actions";
import { type JobStatus, LIMITS, regenerateNote, type Standing } from "./writers";

/** A day as Regenerate asks about it. */
export interface RegenerateTarget {
  target: string;
  /** The day in words, for the dialog's title. */
  name: string;
  written: boolean;
  edited: boolean;
  standing: Standing;
  /** The day's live job, if any. */
  status: JobStatus | null;
}

/** Regenerate for a day written, Write for one not. */
export const verbOf = (written: boolean) => (written ? "Regenerate" : "Write");

/** The button that opens the dialog, closed while the day's job is running; its pill says so. */
export function RegenerateButton({
  day,
  size,
  onPress,
}: {
  day: RegenerateTarget;
  size?: "small" | "regular";
  onPress: () => void;
}) {
  return (
    <Button size={size} disabled={day.status === "running"} onClick={onPress}>
      {verbOf(day.written)}
    </Button>
  );
}

/**
 * A small dialog with an optional note, an instruction for this day alone, that queues a job the
 * writer takes within a minute. It says plainly when the day is past or may already be read,
 * and when a person's edits would be written over, which puts its button in the danger register.
 * Drawn apart from any table, so a press in it
 * never reaches a row's link.
 */
export function RegenerateDialog({
  writer,
  day,
  onClose,
}: {
  writer: string;
  /** The day asked about; null keeps the dialog closed. */
  day: RegenerateTarget | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // The day last asked about, so the dialog keeps its words while it closes; a refresh beneath
  // the open dialog (the page reads again while a job is live) brings its standing up to date.
  const [shown, setShown] = useState(day);
  useEffect(() => {
    if (day) setShown(day);
  }, [day]);
  // Each day opens on an empty note.
  const opened = day?.target ?? null;
  useEffect(() => {
    if (opened === null) return;
    setNote("");
    setWhy(null);
  }, [opened]);
  const verb = verbOf(shown?.written ?? true);
  return (
    <FieldDialog
      open={day !== null}
      onClose={onClose}
      title={shown ? `${verb} ${shown.name}` : verb}
      note={shown ? regenerateNote(shown) || undefined : undefined}
      busy={pending}
      error={why}
      destructive={shown?.edited ?? false}
      saveLabel={verb}
      onSave={() =>
        day &&
        start(async () => {
          const refused = await tried(requestWriterJob(writer, day.target, note));
          setWhy(refused);
          if (!refused) {
            onClose();
            router.refresh();
          }
        })
      }
    >
      <TextArea
        aria-label="Note"
        data-autofocus
        rows={3}
        value={note}
        placeholder="An instruction for this day only"
        maxLength={LIMITS.note}
        disabled={pending}
        onChange={(e) => setNote(e.target.value)}
      />
    </FieldDialog>
  );
}

/** The button and its dialog together, for a place with no table around it: a day's sheet. */
export function Regenerate({ writer, day }: { writer: string; day: RegenerateTarget }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <RegenerateButton day={day} onPress={() => setOpen(true)} />
      <RegenerateDialog writer={writer} day={open ? day : null} onClose={() => setOpen(false)} />
    </>
  );
}
