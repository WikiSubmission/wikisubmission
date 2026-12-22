"use client";

import { Button, FieldDialog } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../components/failure";
import { useEditAccess } from "./edit-access";

/**
 * Remove a record, asked first in the centered card, since it cannot come back: a button in the
 * danger register, the question, and on a yes the way back to where the record was listed.
 */
function RemoveRecordControl({
  label,
  note,
  remove,
  back,
  confirm = "Remove",
}: {
  /** The button's and the dialog's words: "Remove contact". */
  label: string;
  /** What will happen, in one line. */
  note: string;
  remove: () => Promise<string | null>;
  /** Where to go once it is gone. */
  back: string;
  /** The dialog's button: "Remove", or "Discard" for a draft. */
  confirm?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      {/* Its own width in a column too, where a button would otherwise stretch across the page. */}
      <Button destructive className="w-fit" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {why && !open ? <Failure why={why} /> : null}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        note={note}
        destructive
        busy={pending}
        error={why}
        saveLabel={confirm}
        onSave={() =>
          start(async () => {
            const failed = await remove().catch(() => "Not removed.");
            setWhy(failed);
            if (!failed) {
              setOpen(false);
              router.push(back, { scroll: false });
            }
          })
        }
      />
    </>
  );
}

/** Shown only where the viewer may edit this part (`EditGate`). */
export function RemoveRecord(props: Parameters<typeof RemoveRecordControl>[0]) {
  return useEditAccess() ? <RemoveRecordControl {...props} /> : null;
}
