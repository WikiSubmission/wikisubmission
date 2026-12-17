import type { Returns } from "@ws/db";
import { count } from "../format.ts";

type Day = Returns<"ai_usage_days">[number];
type Answers = Pick<Day, "answers"> & Partial<Pick<Day, "guest_answers" | "member_answers">>;

export function unclassified(row: Answers) {
  return row.answers - (row.member_answers ?? 0) - (row.guest_answers ?? 0);
}

/** Earlier answers have no sign-in record. Never infer it from the chats still saved. */
export function answerSplit(rows: Answers[]) {
  let signed = 0,
    guests = 0,
    unknown = 0;
  for (const row of rows) {
    signed += row.member_answers ?? 0;
    guests += row.guest_answers ?? 0;
    unknown += unclassified(row);
  }
  if (unknown && !signed && !guests) return `Unclassified ${count(unknown)}`;
  return [
    `Signed in ${count(signed)}`,
    `Guest ${count(guests)}`,
    unknown > 0 ? `Unclassified ${count(unknown)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
