import type { GeometryTone } from "@ws/ui";

/**
 * How a sura's tile is drawn wherever one appears (the front page's Chapters, a page's card):
 * the rays pattern, and a tone from this order by the sura's place, so Sura 3 is the same color
 * everywhere.
 */
export const CHAPTER_TILE = {
  seed: "chapters",
  pattern: "rays",
  tones: ["teal", "rose", "indigo", "amber", "sage", "plum"] as GeometryTone[],
} as const;

export const chapterTone = (n: number): GeometryTone =>
  CHAPTER_TILE.tones[(n - 1) % CHAPTER_TILE.tones.length] ?? "indigo";

/**
 * How the introduction and an appendix are drawn until their painting is made, as the app draws
 * them: one pattern for all, appendix 4's waves in its corner, and a tone by the appendix's number
 * as a sura takes its own (the introduction plum), so a row of them alternates in color.
 */
export const DOCUMENT_TILE = { seed: "appendix-4", pattern: "waves" } as const;

export const documentTone = (n: number | undefined): GeometryTone =>
  n === undefined ? "plum" : chapterTone(n);

/**
 * How a subject's tile is drawn in its kind's row and grid, as the app draws them: one seed a
 * kind, chosen for its corner (the figures' pattern mirrored), and the kind's tones taken in turn
 * by place, so a row drawn in a new order never sets one color twice running.
 */
export const SUBJECT_TILES = {
  topic: { seed: "topic", tones: ["teal", "rose", "indigo", "amber", "plum", "sage"] },
  theme: { seed: "theme-row", tones: ["indigo", "teal", "sage", "amber", "rose", "plum"] },
  figure: { seed: "figure-row", tones: ["amber", "plum", "teal", "rose", "indigo", "sage"] },
} as const satisfies Record<string, { seed: string; tones: readonly GeometryTone[] }>;

/** Each kind of subject's geometry, which its tiles keep wherever they stand. */
export const SUBJECT_PATTERNS = { topic: "petals", theme: "star", figure: "rays" } as const;

export const subjectTone = (kind: keyof typeof SUBJECT_TILES, place: number): GeometryTone => {
  const { tones } = SUBJECT_TILES[kind];
  return tones[place % tones.length] ?? "indigo";
};

/**
 * A tone for a card in rows filled a row at a time, `cols` to a row: one step along a row and two
 * down a column, so no two cards side by side, one above another or corner to corner share one,
 * whatever kinds a mixed row draws together.
 */
export const placedTone = (
  tones: readonly GeometryTone[],
  index: number,
  cols: number,
): GeometryTone => {
  const across = index % Math.max(1, cols);
  const down = Math.floor(index / Math.max(1, cols));
  return tones[(across + 2 * down) % tones.length] ?? "indigo";
};
