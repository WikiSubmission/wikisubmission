// The suggestion shelves, as the suggest worker writes them to quran_suggestions and the
// sura index reads them back.

/** The shelf a card sits on. */
export type ShelfSection = "today" | "themes" | "figures" | "questions" | "appendices";

/** What a card opens. A question card's title is the question, as the chat is first asked it. */
export type ShelfKind = "verse" | "chapter" | "appendix" | "search" | "question";
