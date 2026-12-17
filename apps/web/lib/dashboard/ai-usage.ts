import type { Returns } from "@ws/db";
import { count } from "../format.ts";

type Answers = Pick<
  Returns<"ai_usage_days">[number],
  "answers" | "guest_answers" | "member_answers"
>;

/** Earlier answers have no sign-in record. Never infer it from the chats still saved. */
export function answerSplit(rows: Answers[]) {
  let signed = 0,
    guests = 0,
    total = 0;
  for (const row of rows) {
    signed += row.member_answers;
    guests += row.guest_answers;
    total += row.answers;
  }
  const unknown = total - signed - guests;
  return [
    `Signed in ${count(signed)}`,
    `Guest ${count(guests)}`,
    unknown > 0 ? `Unclassified ${count(unknown)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
