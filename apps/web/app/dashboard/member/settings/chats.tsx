"use client";

import { Button, ButtonLink, Fact, Facts, FieldDialog, useToast, VStack } from "@ws/ui";
import { useState, useTransition } from "react";
import { CHATS_EXPORT } from "../../../../lib/ai/chat-links";
import { removeSavedChats } from "../../../../lib/ai/chat-saved";
import { chatsHref, plainState } from "../../../../lib/reader/href";

/**
 * The account's saved chats with SubmissionAI as rows of a panel: the way to them (the chat's
 * sheet opened on its History, as the app's Chats beside its switch), a download of every one,
 * and their removal, which asks first and cannot be undone. Once they are gone a toast says so
 * and the row that removes them goes, with nothing left to remove. One chat is removed from
 * History.
 */
export function Chats() {
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { toast, show } = useToast();
  return (
    <VStack spacing="sm">
      <Facts label="Chats">
        <Fact
          name="Your chats"
          detail="Kept until you remove them or close your account. Only you see them."
        >
          <ButtonLink size="small" href={chatsHref(plainState)}>
            Open
          </ButtonLink>
        </Fact>
        <Fact name="Download" detail={null}>
          <ButtonLink size="small" as="a" href={CHATS_EXPORT} download>
            Download
          </ButtonLink>
        </Fact>
        {done ? null : (
          <Fact name="Remove all" detail={null}>
            <Button size="small" destructive onClick={() => setAsking(true)}>
              Remove
            </Button>
          </Fact>
        )}
      </Facts>
      {toast}
      <FieldDialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Remove all chats"
        note="Every saved chat is removed from your account now. This cannot be undone."
        destructive
        busy={pending}
        error={why}
        saveLabel="Remove all"
        onSave={() =>
          start(async () => {
            try {
              await removeSavedChats();
              setDone(true);
              setAsking(false);
              show("Chats removed");
            } catch {
              setWhy("Your chats were not removed. Try again.");
            }
          })
        }
      />
    </VStack>
  );
}
