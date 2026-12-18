/**
 * The words of the Daily reading, the Quran's day for everyone: the calendar, the day, its study,
 * its deck of cards, and the day's prayers on the sun path.
 */
export const DAILY = {
  title: "Daily reading",
  /** The calendar: its month, the way between months, and the phone's strip. */
  monthView: "Month",
  weekView: "Week",
  previousMonth: (name: string) => `Back to ${name}`,
  nextMonth: (name: string) => `On to ${name}`,
  /** A day's tile read aloud: its date, its title, and whether it is open. */
  dayTile: (date: string, title: string | null, locked: boolean) =>
    [date, title, locked ? "not open yet" : null].filter(Boolean).join(", "),
  /** The day's prayers on the sun path. */
  prayers: "Prayers",
  /** The day's card: what kind of day, where it is in the Quran, and its actions. */
  passage: "Passage",
  topic: "Topic",
  sura: (n: number, name: string | null) => (name ? `Sura ${n}, ${name}` : `Sura ${n}`),
  /** The date button on the front's card, for a reader: "Calendar, Friday, December 18". */
  calendar: (day: string) => `Calendar, ${day}`,
  study: "Learn",
  cards: "Flashcards",
  opensOn: (day: string) => `Opens on ${day}.`,
  noDay: "Nothing is written for this day.",
  /** The Learn sheet. */
  studyOf: (place: string) => `Learn · ${place}`,
  noStudy: "Nothing to learn for this day yet.",
  /** The Learn sheet's row of readings: the day's own first, then where the Quran says more. */
  readOn: "Read on",
  ownPassage: "The day's passage, in the reader",
  ownSura: "The day's sura, in the reader",
  done: "Done",
  /** The deck: the way out, the card's place, its actions and its branches. */
  close: "Close",
  cardOf: (n: number, total: number) => `${n} of ${total}`,
  showAnswer: "Show answer",
  previous: "Previous",
  next: "Next",
  noCards: "No cards for this day yet.",
  ask: "Ask",
  /** Names the row of verses under an answer, for assistive technology. */
  verses: "Verses",
  /** The fold over the verses an answer rests on, after Ask. */
  seeVerses: (n: number) => (n === 1 ? "Verse" : "Verses"),
} as const;
