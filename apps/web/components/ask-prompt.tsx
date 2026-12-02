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
 * Questions to start with, the daily run's, as a wall of brick across the page: each a press that
 * opens a new conversation already asking it.
 */
export function AskExamples({ questions }: { questions: readonly string[] }) {
  return (
    <Bricks label="Questions to ask" alignment="leading" shuffle>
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
