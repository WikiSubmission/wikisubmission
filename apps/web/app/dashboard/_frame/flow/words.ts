// What a flow's words mean apart from how they are drawn, so it can be tested without a page.

/** The word a key names. */
export const wordOf = <W extends { key: string }>(words: readonly W[], key: string) =>
  words.find((w) => w.key === key);

/**
 * The choices a word opens, and whether they are chosen by their pictures: only where every one
 * has a picture, since a row that mixes the two reads as two sets. None for a word that only asks.
 */
export function answersOf<C extends { picture?: unknown }>(word: {
  choices?: readonly C[];
}): { list: readonly C[]; pictures: boolean } | null {
  const list = word.choices;
  if (!list) return null;
  return { list, pictures: list.length > 0 && list.every((c) => Boolean(c.picture)) };
}

const and = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

/** Several names as a sentence says them: "Yusuf, Sami and Zain". */
export const namesOf = (names: readonly string[]) => and.format(names).replace(/, and /u, " and ");

const ORDINALS = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
];
/** A place in a list as a sentence says it: "third", "14th". */
export function placeOf(index: number): string {
  const n = index + 1;
  const word = ORDINALS[index];
  if (word) return word;
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const end = teen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
  return `${n}${end}`;
}

/** The moves a place offers, as choices: only those that change it. */
export function movesFrom(index: number, count: number) {
  const moves = [
    { value: "0", label: "First", from: 1 },
    { value: String(index - 1), label: "Earlier", from: 2 },
    { value: String(index + 1), label: "Later", to: 3 },
    { value: String(count - 1), label: "Last", to: 2 },
  ];
  return moves
    .filter((m) => (m.from !== undefined ? index >= m.from : index <= count - (m.to ?? 0)))
    .map(({ value, label }) => ({ value, label }));
}

/** A list with one of its own moved to another place. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}
