import { keyOf } from "./index.ts";

/*
 * A day's deck (`quran_days.cards`, held to its shape by `day_cards_ok`): the cards as the
 * browser reads them, the address that opens the deck, and the way through it. Pure, so a test
 * runs it without a browser.
 */

/** A card: a question or prompt, its answer, and the verses it rests on, one to three. */
export interface Card {
  front: string;
  back: string;
  verses: string[];
}

/** A card of the day, with the deeper cards it leads to: none to two, one level only. */
export interface DeckCard extends Card {
  deeper: Card[];
}

/** The most verses a card names, and the most deeper cards a card holds, as the table holds them. */
const VERSES = 3;
const DEEPER = 2;

const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

/** A card as stored, or null where it lacks a front, a back or a verse. */
function cardOf(value: unknown): Card | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { front, back, verses } = value as { front?: unknown; back?: unknown; verses?: unknown };
  if (!text(front) || !text(back) || !Array.isArray(verses)) return null;
  const keys = [...new Set(verses.filter((v): v is string => text(v) && keyOf(v) !== null))];
  if (!keys.length) return null;
  return { front: front.trim(), back: back.trim(), verses: keys.slice(0, VERSES) };
}

/** A day's cards as stored, in order, any that does not hold its shape left out; [] for none. */
export function cardsOf(value: unknown): DeckCard[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const card = cardOf(v);
    if (!card) return [];
    const deeper = (v as { deeper?: unknown }).deeper;
    return [
      {
        ...card,
        deeper: (Array.isArray(deeper) ? deeper : [])
          .flatMap((d) => cardOf(d) ?? [])
          .slice(0, DEEPER),
      },
    ];
  });
}

/** The address's word that opens the deck over the Daily reading: `/quran/daily?cards`. */
export const DECK_PARAM = "cards";

/** A query with the deck opened or closed, the rest of it as it was: "?t=french&cards". */
export function deckQuery(search: string, open: boolean): string {
  const parts = search
    .replace(/^\?/, "")
    .split("&")
    .filter((p) => p && p.split("=")[0] !== DECK_PARAM);
  if (open) parts.push(DECK_PARAM);
  return parts.length ? `?${parts.join("&")}` : "";
}

/**
 * Where the deck stands: the card shown, the cards turned to their backs, and the deeper questions
 * dropped open, each by its card and its place among the card's (`deeperKey`).
 */
export interface DeckPlace {
  at: number;
  turned: ReadonlySet<number>;
  deeper: ReadonlySet<string>;
}

/** A deeper question's place in the deck: its card's, then its own among the card's. */
export const deeperKey = (card: number, question: number) => `${card}:${question}`;

export const deckStart: DeckPlace = { at: 0, turned: new Set(), deeper: new Set() };

/** What a reader does in the deck: step, turn the card, or drop a deeper question open or shut. */
export type DeckMove = "previous" | "next" | "turn" | { deeper: number };

/**
 * The deck after a move, among `count` cards: Previous and Next stop at the ends (Next on the
 * last card is the deck's to close), a turn shows the back or the front again, as a card in the hand
 * turns either way, and a deeper question on the back drops open with its answer, or folds again.
 */
export function stepDeck(place: DeckPlace, move: DeckMove, count: number): DeckPlace {
  const { at, turned, deeper } = place;
  switch (move) {
    case "previous":
      return at > 0 ? { ...place, at: at - 1 } : place;
    case "next":
      return at < count - 1 ? { ...place, at: at + 1 } : place;
    case "turn": {
      const shown = new Set(turned);
      if (!shown.delete(at)) shown.add(at);
      return { ...place, turned: shown };
    }
    default: {
      const key = deeperKey(at, move.deeper);
      const open = new Set(deeper);
      if (!open.delete(key)) open.add(key);
      return { ...place, deeper: open };
    }
  }
}
