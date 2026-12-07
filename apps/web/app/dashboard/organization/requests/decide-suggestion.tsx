"use client";

import { PageSheetFooter } from "@ws/reader";
import { Button, FieldDialog, TextArea } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { NOTE_PLACEHOLDER } from "../../../../content/access";
import { NOT_SAVED } from "../../../../content/errors";
import { decideSuggestion } from "../../../../lib/suggestions/actions";

/**
 * An open suggestion's answer, in its sheet: an optional note to the person who sent it, then, at
 * the sheet's foot, Dismiss, which asks first since they are told at once and it cannot be taken
 * back, or Mark as made once the change is in. They are told either way, and never by whom.
 */
export function DecideSuggestion({ id, who, what }: { id: string; who: string; what: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [dismissing, setDismissing] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const decide = (made: boolean) =>
    start(async () => {
      const failed = await decideSuggestion(id, made, note).catch(() => NOT_SAVED);
      setWhy(failed);
      if (!failed) {
        setDismissing(false);
        router.refresh();
      }
    });
  return (
    <>
      <TextArea
        aria-label={NOTE_PLACEHOLDER}
        placeholder={NOTE_PLACEHOLDER}
        rows={3}
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {why && !dismissing ? <Failure why={why} /> : null}
      <PageSheetFooter>
        <Button
          disabled={pending}
          onClick={() => {
            setWhy(null);
            setDismissing(true);
          }}
        >
          Dismiss
        </Button>
        <Button variant="primary" disabled={pending} onClick={() => decide(true)}>
          Mark as made
        </Button>
      </PageSheetFooter>
      <FieldDialog
        open={dismissing}
        onClose={() => setDismissing(false)}
        title="Dismiss"
        note={
          note.trim()
            ? `${who} will be told their suggestion for ${what} was dismissed, with your note.`
            : `${who} will be told their suggestion for ${what} was dismissed.`
        }
        busy={pending}
        error={why}
        saveLabel="Dismiss"
        onSave={() => decide(false)}
      />
    </>
  );
}
