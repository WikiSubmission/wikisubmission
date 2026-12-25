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
