"use client";

import { Button, FieldDialog, HStack, TextArea } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { NOTE_PLACEHOLDER, PERMISSIONS } from "../../../../content/access";
import { NOT_SAVED } from "../../../../content/errors";
import { decideRequest } from "../../_frame/contribution-actions";

/**
 * Approve, which grants the request, or Decline, which takes a note to the person who asked. Each
 * asks first, naming the person and what they would hold, since it acts at once and they are told
 * either way. A refusal is said in the question it answers.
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
  const [asking, setAsking] = useState<"approve" | "decline" | null>(null);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const decide = (approve: boolean, words = "") =>
    start(async () => {
      const failed = await decideRequest(id, approve, words).catch(() => NOT_SAVED);
      setWhy(failed);
      if (!failed) {
        setAsking(null);
        router.refresh();
      }
    });
  const ask = (what: "approve" | "decline") => {
    setWhy(null);
    setAsking(what);
  };
  return (
    // One row, never wrapped: the table's control column fits the two buttons side by side.
    <HStack spacing="xs" className="flex-nowrap justify-end">
      <Button size="small" disabled={pending} onClick={() => ask("decline")}>
        Decline
      </Button>
      {/* Bordered, as Decline is: a queue of rows is many equal choices, none of them the view's one lead. */}
      <Button size="small" disabled={pending} onClick={() => ask("approve")}>
        Approve
      </Button>
      <FieldDialog
        open={asking === "approve"}
        onClose={() => setAsking(null)}
        title="Approve"
        note={`${who} will be able to ${PERMISSIONS.verb(manages)} ${what} and will be told.`}
        busy={pending}
        error={why}
        saveLabel="Approve"
        onSave={() => decide(true)}
      />
      <FieldDialog
        open={asking === "decline"}
        onClose={() => setAsking(null)}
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
