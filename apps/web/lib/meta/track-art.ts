import { designTokens } from "@ws/tokens";
import { geometryFor } from "@ws/ui";
import sharp from "sharp";

/*
 * A track's artwork as a card draws it: its cover, or without one what stands in for it in the
 * player (`Artwork`), the note on the tone its id picks, over the pixels that drift there
 * (`TileField`). The site draws those in WebGL, which a server has not, so one still of the same
 * field is drawn here, and a track has the same color where its link is posted as where it plays.
 */

/** Music's note, the drawing the site's `MusicGlyph` shows, on a 24 by 24 field. */
export const NOTE_PATH =
  "m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 0 1-.99-3.467l2.31-.66A2.25 2.25 0 0 0 9 15.553Z";

/** How many dots stand across the artwork, and how much of the tone's own color they keep. */
const DOTS = { across: 56, keep: 0.4, strength: 0.5 } as const;

/** A lattice point's value, 0 to 1, from its whole coordinates alone. */
function lattice(x: number, y: number): number {
  const vx = Math.imul(x, 2246822519) >>> 0;
  const vy = Math.imul(y, 3266489917) >>> 0;
  let h = (vx ^ (vy + 2654435769 + (vx << 6) + (vx >>> 2))) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  return (h >>> 8) / 16777216;
}

/** The lattice read between its points, eased so no crease shows where cells meet. */
function field(x: number, y: number): number {
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  const ease = (f: number) => f * f * f * (f * (f * 6 - 15) + 10);
  const [ex, ey] = [ease(x - cx), ease(y - cy)];
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(
    mix(lattice(cx, cy), lattice(cx + 1, cy), ex),
    mix(lattice(cx, cy + 1), lattice(cx + 1, cy + 1), ex),
    ey,
  );
}

/** How much tide it takes to light the dot at a cell: the ordered dither a halftone uses. */
function turn(x: number, y: number): number {
  const [a, b] = [x & 3, y & 3];
  const order = ((a ^ b) & 1) * 8 + (b & 1) * 4 + (((a ^ b) >> 1) & 1) * 2 + ((b >> 1) & 1);
  return (order + 0.5) / 16;
}

/** The dots lit for a seed, as columns and rows of the field. */
function litDots(seed: string): Array<[number, number]> {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const drift = (((h >>> 0) % 1000) + 1) * 0.05;
  const dots: Array<[number, number]> = [];
  for (let y = 0; y < DOTS.across; y++)
    for (let x = 0; x < DOTS.across; x++) {
      const [px, py] = [(x / DOTS.across) * 3, (y / DOTS.across) * 3];
      const tide =
        field(px + drift, py - drift * 0.6) * 0.65 +
        field(px * 2.3 - drift * 0.8 + 7.1, py * 2.3 - drift * 0.3 + 7.1) * 0.35;
      if (turn(x, y) <= Math.min(0.85, (tide - 0.56) * 2.4 + 0.3)) dots.push([x, y]);
    }
  return dots;
}

/**
 * What stands in for a cover, square at a size in pixels, as a PNG. The seed is the track's id. The
 * note is for what is heard: a clip or a document in Studio is the tone and its dots alone.
 */
export function standInArtwork(seed: string, size: number, heard = true): Promise<Buffer> {
  const tone = designTokens.color[`tile-${geometryFor(seed).tone}`].dark;
  const white = designTokens.color["accent-ink"].light;
  const dots = litDots(seed)
    .map(([x, y]) => `<circle cx="${x + 0.5}" cy="${y + 0.5}" r=".36"/>`)
    .join("");
  const note = size / 3;
  return sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
        `<rect width="100%" height="100%" fill="${tone}"/>` +
        `<g transform="scale(${size / DOTS.across})" fill="${white}" opacity="${(1 - DOTS.keep) * DOTS.strength}">${dots}</g>` +
        (heard
          ? `<g transform="translate(${note} ${note}) scale(${note / 24})" fill="none" stroke="${white}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${NOTE_PATH}"/></g>`
          : "") +
        "</svg>",
    ),
  )
    .png()
    .toBuffer();
}
