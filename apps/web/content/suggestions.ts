/**
 * A suggested change's words, a case for each kind of thing the site shows that one may be sent
 * about (`suggestions.kind` in the database). A new kind is a case here and a line in the
 * database's `suggestion_subject`; the dialog (`SuggestChange`) is the same for all.
 */
export const SUGGESTION_CASES = {
  community: {
    action: "Suggest a change",
    note: (what: string) =>
      `What should change about ${what}? Whoever keeps it will make the change.`,
    placeholder: "What to change",
  },
} as const;

export type SuggestionKind = keyof typeof SUGGESTION_CASES;

/** What every case shares: the dialog's button, and the words once it is sent. */
export const SUGGESTION = {
  save: "Send",
  sent: "Sent",
  failed: "Not sent.",
} as const;
