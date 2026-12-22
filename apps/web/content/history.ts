/**
 * What history is called wherever it is named: the Scripture bar's glyph, the account menu, the
 * History page and its sheet.
 */
export const HISTORY = "History";

/** The filters over the one list, as its chips name them. */
export const HISTORY_ALL = "All";
export const HISTORY_READING = "Reading";
export const HISTORY_LISTENING = "Listening";
export const HISTORY_SEARCHES = "Searches";
export const HISTORY_QUESTIONS = "Questions";
/** A search's row says it is one, among the visits in the one list. */
export const HISTORY_SEARCHED = "Search";
/** What a row of questions to SubmissionAI says it is, before how many there were that day. */
export const HISTORY_ASKED = "SubmissionAI";

/** What the list says with nothing in it, by its filter. */
export const HISTORY_EMPTY = {
  all: "What you read, listen to and search is kept here.",
  reading: "The suras, verses, appendices and works you read are kept here as you read them.",
  listening: "The recitations and recordings you listen to are kept here.",
  searches: "The searches you run are kept here.",
  questions: "The questions you ask SubmissionAI are kept here, each opening its chat.",
} as const;
/** What the lists say while history is paused. */
export const HISTORY_PAUSED = "History is paused. New reading visits and searches won’t be saved.";

/** What a guest is told, whose history stays in this browser until they sign in. */
export const HISTORY_GUEST = "Keep your history on every device";

/** The field that finds within the list. */
export const HISTORY_FIND = "Find in history";

/** The list's menu, and what each of its choices asks first. */
export const HISTORY_MENU = "History options";
export const HISTORY_PAUSE = "Pause history";
export const HISTORY_RESUME = "Resume history";
export const HISTORY_FORGET_HOUR = "Forget the last hour";
export const HISTORY_FORGET_TODAY = "Forget today";
export const HISTORY_FORGET_ALL = "Forget everything";
export const HISTORY_FORGET_NOTE = {
  hour: "What you read and searched in the last hour is forgotten now.",
  today: "What you read and searched today is forgotten now.",
  all: "Everything you read and searched is forgotten now. This cannot be undone.",
} as const;
/** Recent's Clear beside the account's chats: what goes without them, or with every one. */
export const HISTORY_FORGET_READ = "Forget reading and searches";
export const HISTORY_FORGET_READ_NOTE = "Your chats are kept. This cannot be undone.";
export const HISTORY_FORGET_CHATS = "Forget everything, chats included";
export const HISTORY_FORGET_CHATS_NOTE =
  "Every chat is removed from your account, with everything you read and searched. This cannot be undone.";
/** What History's own forgetting adds for an account, whose questions stay in the list. */
export const HISTORY_CHATS_KEPT = "Your chats are kept.";
export const HISTORY_FORGET = "Forget";
/** A row's own forgetting, for a screen reader with the row's name. */
export const HISTORY_FORGET_ONE = "Forget";
export const HISTORY_NOT_DONE = "Not done. Try again.";

/** A visit's row: how far it went, and that it was listened to. */
export const HISTORY_FINISHED = "Finished";
export const HISTORY_LISTENED = "Listened";
/** How far a work's visit got: the page it was left on. */
export const historyPage = (page: string) => `Page ${page}`;
