// What is done to a picture after the image model has drawn it: the bare edge it leaves is cut away,
// and a reciter's, drawn in gray, takes its colors. Both were asked for in words first and not kept
// to: every picture came with a white margin, and each took the color of the one it was drawn beside.

import { decode, encode } from "fast-png";
import type { Picture } from "./elevenlabs.ts";

/** A pixel this light in every channel is bare paper. A pale ground is darker. */
const BARE = 236;
/** A line is still margin while this much of it is bare: its edge is torn, so never all of it. */
const MARGIN = 0.25;
/** No margin is deeper than this part of the picture; past it, the white is the picture's own. */
const DEEPEST = 1 / 8;
/** Cut past the margin, for the shadow the paper casts at its edge. */
const PAST = 1 / 128;

interface Pixels {
  width: number;
  height: number;
  channels: number;
  data: Uint8Array;
}

/** A PNG's pixels, or nothing for any other file and for one this does not read. */
function pixelsOf({ bytes, type }: Picture): Pixels | null {
  if (type !== "image/png") return null;
  try {
    const { width, height, channels, depth, data, palette } = decode(bytes);
    if (depth !== 8 || channels < 3 || palette) return null;
    return { width, height, channels, data: data as Uint8Array };
  } catch {
    return null;
  }
}

/** How deep the bare margin runs, the same on every side so that what is in the middle stays there. */
function marginOf({ width, height, channels, data }: Pixels): number {
  const bare = (x: number, y: number) => {
    const i = (y * width + x) * channels;
    return Math.min(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0) >= BARE;
  };
  const most = Math.floor(Math.min(width, height) * DEEPEST);
  const depth = (length: number, at: (along: number, deep: number) => boolean) => {
    for (let deep = 0; deep < most; deep++) {
      let count = 0;
      for (let along = 0; along < length; along++) if (at(along, deep)) count++;
      if (count <= length * MARGIN) return deep;
    }
    // White as deep as this is what was drawn, as a snowfield is.
    return 0;
  };
  const deepest = Math.max(
    depth(width, (x, y) => bare(x, y)),
    depth(width, (x, y) => bare(x, height - 1 - y)),
    depth(height, (y, x) => bare(x, y)),
    depth(height, (y, x) => bare(width - 1 - x, y)),
  );
  return deepest && deepest + Math.ceil(Math.min(width, height) * PAST);
}

/** A picture without the bare margin the image model leaves around it; one without is as it came. */
export function trimmed(picture: Picture): Picture {
  const pixels = pixelsOf(picture);
  const margin = pixels ? marginOf(pixels) : 0;
  if (!pixels || !margin) return picture;
  const { width, channels, data } = pixels;
  const wide = width - margin * 2;
  const high = pixels.height - margin * 2;
  const kept = new Uint8Array(wide * high * channels);
  for (let y = 0; y < high; y++) {
    const from = ((y + margin) * width + margin) * channels;
    kept.set(data.subarray(from, from + wide * channels), y * wide * channels);
  }
  return {
    bytes: encode({ width: wide, height: high, channels, data: kept }),
    type: "image/png",
  };
}

/** The tiles' tones, copied from the tokens, which the ai image does not hold. A test keeps them the same. */
export const TONES = {
  indigo: "#4654b0",
  teal: "#237883",
  sage: "#44785d",
  amber: "#a0661f",
  rose: "#a84364",
  plum: "#6f3d8a",
} as const;
type Tone = keyof typeof TONES;
type Rgb = readonly [number, number, number];

/**
 * The colors a reciter's picture may take, as the tone of the figure and its ground, then of the
 * voice. In the order they are given, so that neighbors in a list differ in both, and named so that
 * the ones in use can be told.
 */
export const RECITER_COLORS = [
  ["teal", "amber"],
  ["plum", "rose"],
  ["amber", "teal"],
  ["indigo", "rose"],
  ["sage", "amber"],
  ["rose", "indigo"],
  ["indigo", "amber"],
  ["amber", "plum"],
  ["teal", "rose"],
  ["plum", "amber"],
  ["sage", "plum"],
  ["rose", "teal"],
] as const satisfies ReadonlyArray<readonly [Tone, Tone]>;

const toneOf = (tone: Tone): Rgb => {
  const hex = TONES[tone];
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
};
const mixed = (a: Rgb, b: Rgb, part: number): Rgb =>
  a.map((v, i) => v + ((b[i] ?? 0) - v) * part) as unknown as Rgb;
const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

/** The gray at `part` of the way up through a picture's grays. */
function grayAt(counts: Uint32Array, total: number, part: number): number {
  let seen = 0;
  for (let gray = 0; gray < 256; gray++) {
    seen += counts[gray] ?? 0;
    if (seen >= total * part) return gray;
  }
  return 255;
}

/**
 * A picture in a pair of colors, by how light each part of it is: the figure in the deep shade of the
 * first, the voice in the second, the ground in the pale of the first. The picture's own darkest and
 * lightest are the ends, so one drawn faint takes them as fully as the rest.
 */
export function inColors(picture: Picture, [figure, voice]: readonly [Tone, Tone]): Picture {
  const pixels = pixelsOf(picture);
  if (!pixels) throw new Error(`The picture came as ${picture.type}, which cannot be colored.`);
  const { width, height, channels, data } = pixels;
  const grays = new Uint8Array(width * height);
  const counts = new Uint32Array(256);
  for (let i = 0; i < grays.length; i++) {
    const at = i * channels;
    const gray = Math.round(
      0.2126 * (data[at] ?? 0) + 0.7152 * (data[at + 1] ?? 0) + 0.0722 * (data[at + 2] ?? 0),
    );
    grays[i] = gray;
    counts[gray] = (counts[gray] ?? 0) + 1;
  }
  const low = grayAt(counts, grays.length, 0.02);
  const high = Math.max(grayAt(counts, grays.length, 0.98), low + 1);
  const deep = mixed(toneOf(figure), BLACK, 0.45);
  const middle = mixed(toneOf(voice), WHITE, 0.12);
  const pale = mixed(toneOf(figure), WHITE, 0.74);
  const shades = Array.from({ length: 256 }, (_, gray) => {
    const part = Math.min(1, Math.max(0, (gray - low) / (high - low)));
    return part < 0.5 ? mixed(deep, middle, part * 2) : mixed(middle, pale, part * 2 - 1);
  });
  const colored = new Uint8Array(grays.length * 3);
  for (let i = 0; i < grays.length; i++) {
    const shade = shades[grays[i] ?? 0] ?? WHITE;
    for (let c = 0; c < 3; c++) colored[i * 3 + c] = Math.round(shade[c] ?? 0);
  }
  return { bytes: encode({ width, height, channels: 3, data: colored }), type: "image/png" };
}
