"use client";

import { Button, FieldDialog, Pill, TextArea } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EDIT_REQUEST } from "../../../content/access";
import { askToEdit } from "./contribution-actions";

/**
 * Request to edit one scope of a concern where a list shows it and the viewer holds no grant for
 * it: at an area's heading, at a language's row. A small card for an optional note asks for it
 * (`request_contribution`); once asked, a quiet Requested until a developer decides. `what` names
 * it in the card's note ("the communities of Australia", "French").
 */
export function RequestEdit({
  concern,
  scope,
  what,
  asked,
}: {
  concern: string;
  scope: string;
  what: string;
  asked: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (asked) return <Pill>{EDIT_REQUEST.sent}</Pill>;
  return (
    <>
      <Button size="small" variant="primary" onClick={() => setOpen(true)}>
        {EDIT_REQUEST.action}
      </Button>
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={EDIT_REQUEST.action}
        note={`This requests to edit ${what}.`}
        busy={pending}
        error={why}
        saveLabel={EDIT_REQUEST.save}
        onSave={() =>
          start(async () => {
            const failed = await askToEdit(concern, scope, note).catch(() => EDIT_REQUEST.failed);
            setWhy(failed);
            if (!failed) {
              setOpen(false);
              router.refresh();
            }
          })
        }
      >
        <TextArea
          data-autofocus
          aria-label={EDIT_REQUEST.placeholder}
          placeholder={EDIT_REQUEST.placeholder}
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FieldDialog>
    </>
  );
}
