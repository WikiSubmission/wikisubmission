"use client";
import { Button, SparkleGlyph } from "@ws/ui";
import { beginWorkChat } from "../../lib/ai/chat-session";
import { openChat } from "../../lib/reader/overlay";

/** Ask: opens a conversation about this one work, its field ready to type into. */
export function AskWork({ work, title }: { work: string; title: string }) {
  return (
    <Button
      onClick={() => {
        beginWorkChat(work, title);
        openChat();
      }}
    >
      <SparkleGlyph aria-hidden />
      Ask
    </Button>
  );
}
