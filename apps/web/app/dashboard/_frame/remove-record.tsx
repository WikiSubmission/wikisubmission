"use client";

import { Button, FieldDialog } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useEditAccess } from "./edit-access";

/** The question a removal asks first, in the centered card, since what is removed cannot come back. */
export function RemoveDialog({
  open,
  onClose,
  title,
  note,
  remove,
  onRemoved,
  confirm = "Remove",
}: {
  open: boolean;
  onClose: () => void;
  /** "Remove contact". */
  title: string;
  /** What will happen, in one line. */
  note: string;
  remove: () => Promise<string | null>;
  onRemoved: () => void;
  /** The dialog's button: "Remove", or "Discard" for a draft. */
  confirm?: string;
}) {
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <FieldDialog
      open={open}
      onClose={() => {
        setWhy(null);
        onClose();
      }}
      title={title}
      note={note}
      destructive
      busy={pending}
      error={why}
      saveLabel={confirm}
      onSave={() =>
        start(async () => {
          const failed = await remove().catch(() => "Not removed.");
          setWhy(failed);
          if (!failed) onRemoved();
        })
      }
    />
  );
}

/** Remove a record: a button in the danger register, the question, and the way back to its list. */
function RemoveRecordControl({
  label,
  note,
  remove,
  back,
  confirm,
}: {
  /** The button's and the dialog's words: "Remove contact". */
  label: string;
  note: string;
  remove: () => Promise<string | null>;
  /** Where to go once it is gone. */
  back: string;
  confirm?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* Its own width in a column too, where a button would otherwise stretch across the page. */}
      <Button destructive className="w-fit" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <RemoveDialog
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        note={note}
        remove={remove}
        onRemoved={() => {
          setOpen(false);
          router.push(back, { scroll: false });
        }}
        {...(confirm ? { confirm } : {})}
      />
    </>
  );
}

/** Shown only where the viewer may edit this part (`EditGate`). */
export function RemoveRecord(props: Parameters<typeof RemoveRecordControl>[0]) {
  return useEditAccess() ? <RemoveRecordControl {...props} /> : null;
}
