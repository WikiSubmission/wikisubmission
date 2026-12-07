"use client";

import { Button, FieldDialog, HStack, TextArea } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { NOTE_PLACEHOLDER, PERMISSIONS } from "../../../../content/access";
import { NOT_SAVED } from "../../../../content/errors";
import { decideRequest } from "../../_frame/contribution-actions";

/**
 * Approve, which grants the request at once, or Decline, which asks first for a note to the person
 * who asked; they are told either way. A refusal is said beside them.
 */
export function Decide({
  id,
  who,
  what,
  manages,
}: {
  id: string;
  who: string;
  what: string;
  /** The request is to manage a community, said in the permission's own verb. */
  manages: boolean;
}) {
  const router = useRouter();
  const [why, setWhy] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const decide = (approve: boolean, words = "") =>
    start(async () => {
      const failed = await decideRequest(id, approve, words).catch(() => NOT_SAVED);
      setWhy(failed);
      if (!failed) {
        setDeclining(false);
        router.refresh();
      }
    });
  return (
    // One row, never wrapped: the table's control column fits the two buttons side by side.
    <HStack spacing="xs" className="flex-nowrap justify-end">
      {why && !declining ? <Failure why={why} /> : null}
      <Button size="small" disabled={pending} onClick={() => setDeclining(true)}>
        Decline
      </Button>
      {/* Bordered, as Decline is: a queue of rows is many equal choices, none of them the view's one lead. */}
      <Button size="small" disabled={pending} onClick={() => decide(true)}>
        Approve
      </Button>
      <FieldDialog
        open={declining}
        onClose={() => setDeclining(false)}
        title="Decline"
        note={`${who} will be told their request to ${PERMISSIONS.verb(manages)} ${what} was declined, with your note.`}
        busy={pending}
        error={why}
        saveLabel="Decline"
        onSave={() => decide(false, note)}
      >
        <TextArea
          data-autofocus
          aria-label={NOTE_PLACEHOLDER}
          placeholder={NOTE_PLACEHOLDER}
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FieldDialog>
    </HStack>
  );
}
