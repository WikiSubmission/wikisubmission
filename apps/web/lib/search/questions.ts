const ASKS =
  /^(who|what|why|how|when|where|which|whom|whose|is|are|was|were|do|does|did|can|could|should|would|will|explain|tell|define|describe|compare)\b/i;

/** Whether a query reads as a question, which SubmissionAI is offered to answer. */
export const asksQuestion = (raw: string) => {
  const q = raw.trim();
  return q.endsWith("?") || (ASKS.test(q) && q.split(/\s+/).length >= 3);
};

/**
 * What SubmissionAI is asked where no topic goes by the words typed: the words as they stand where
 * they already ask something, else a question about them.
 */
export function askTopic(query: string): string {
  const words = query.trim().replace(/\s+/g, " ");
  return asksQuestion(words) ? words : `What does the Quran teach about ${words}?`;
}
