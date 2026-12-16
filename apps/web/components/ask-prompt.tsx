"use client";

import {
  BACKDROP_HOST,
  Backdrop,
  Bricks,
  CardLink,
  CardTitle,
  ChevronGlyph,
  Chip,
  cn,
  SparkleGlyph,
} from "@ws/ui";
import { ASK_ACTION } from "../content/assistant";
import { openChat, openOverlay } from "../lib/reader/overlay";

/**
 * The way into the chat over the page it is on, as the app's Explore has it (`WayCard`): a card
 * with the sparkle and the name on the meridians and a chevron at its end, which says what the
 * section is with no heading over it. A press raises the chat over the page; the conversation in
 * this tab carries on.
 */
export function AskPrompt() {
  return (
    <CardLink
      as="button"
      type="button"
      onClick={openChat}
      className={cn(BACKDROP_HOST, "flex w-full items-center gap-sm py-lg text-start")}
    >
      <Backdrop kind="meridians" place="band" />
      <SparkleGlyph aria-hidden />
      <CardTitle font="heading">{ASK_ACTION}</CardTitle>
      <span className="flex-1" />
      <ChevronGlyph color="tertiary" aria-hidden />
    </CardLink>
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
