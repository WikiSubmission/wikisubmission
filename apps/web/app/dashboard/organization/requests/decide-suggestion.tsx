"use client";

import { Button, HStack, TextArea, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { NOT_SAVED } from "../../../../content/errors";
import { decideSuggestion } from "../../../../lib/suggestions/actions";

/**
 * An open suggestion's answer, in its sheet: an optional note to the person who sent it, then
 * Dismiss, or Made once the change is in. They are told either way, and never by whom.
 */
export function DecideSuggestion({ id }: { id: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const decide = (made: boolean) =>
    start(async () => {
      const failed = await decideSuggestion(id, made, note).catch(() => NOT_SAVED);
      setWhy(failed);
      if (!failed) router.refresh();
    });
  return (
    <VStack spacing="sm">
      <TextArea
        aria-label="Note to them (optional)"
        placeholder="Note to them (optional)"
        rows={3}
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <HStack spacing="xs" className="justify-end">
        {why ? <Failure why={why} /> : null}
        <Button size="small" disabled={pending} onClick={() => decide(false)}>
          Dismiss
        </Button>
        <Button size="small" variant="primary" disabled={pending} onClick={() => decide(true)}>
          Made
        </Button>
      </HStack>
    </VStack>
  );
}
