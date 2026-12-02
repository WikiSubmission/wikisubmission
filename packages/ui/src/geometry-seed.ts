/*
 * What a seed picks for a card's geometry: the pattern, the tone and the corner. It is apart from
 * the drawings so a test can pin it, since a change to the hash recolors every account and card
 * on the next deploy.
 */
export const GEOMETRY_KINDS = ["star", "rings", "rays", "petals", "steps", "waves"] as const;
export type GeometryKind = (typeof GEOMETRY_KINDS)[number];

export const GEOMETRY_TONES = ["indigo", "teal", "sage", "amber", "rose", "plum"] as const;
export type GeometryTone = (typeof GEOMETRY_TONES)[number];

/** The four corners a pattern can sit in, as mirrorings of its drawing. */
export const GEOMETRY_FLIPS = ["none", "scaleX(-1)", "scaleY(-1)", "scale(-1, -1)"] as const;

/** A stable pick for a seed: FNV-1a over the seed, then the pattern, the tone, and the corner. */
export function geometryFor(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h >>>= 0;
  return {
    kind: GEOMETRY_KINDS[h % GEOMETRY_KINDS.length] as GeometryKind,
    tone: GEOMETRY_TONES[(h >>> 8) % GEOMETRY_TONES.length] as GeometryTone,
    flip: (h >>> 16) % GEOMETRY_FLIPS.length,
  };
}
