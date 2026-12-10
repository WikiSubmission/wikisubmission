"use client";

import { Bricks, Chip, PromptButton, SparkleGlyph } from "@ws/ui";
import { MESSAGE_PROMPT } from "../content/assistant";
import { openChat, openOverlay } from "../lib/reader/overlay";

/**
 * The way into the chat over the page it is on, drawn as the composer it opens: the conversation
 * in this tab carries on, the field ready to type into.
 */
export function AskPrompt() {
  return (
    <PromptButton glyph={<SparkleGlyph />} onClick={openChat}>
      {MESSAGE_PROMPT}
    </PromptButton>
  );
}

/**
 * Questions to start with, the daily run's, as one row across the page that loops, as the app's:
 * each a press that opens a new conversation already asking it. One row rather than a wall of
 * three, so the section stays light under the way in.
 */
export function AskExamples({ questions }: { questions: readonly string[] }) {
  return (
    <Bricks label="Questions to ask" rows={1} alignment="leading" shuffle>
      {questions.map((q) => (
        // The sparkle before each, as the way in has it: a question for SubmissionAI.
        <Chip key={q} onClick={() => openOverlay({ kind: "chat" }, q)}>
          <SparkleGlyph color="accent" aria-hidden />
          {q}
        </Chip>
      ))}
    </Bricks>
  );
}
