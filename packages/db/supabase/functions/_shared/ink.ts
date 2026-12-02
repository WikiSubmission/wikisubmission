// Ink to transparency, for a graphic drawn as ink alone. A drawing in a single ink on paper is the
// one kind of picture that stands on any page: black lines on nothing. The image model draws the
// lines on cream paper even when asked for a transparent ground, so the service takes the paper
// away before the picture is stored: how dark a pixel is, against the picture's own paper, becomes
// how opaque the ink is, and the ink is neutral black. Laid on a white page that is the drawing as
// drawn, and a dark page inverts it to white lines, so one stored picture serves both appearances
// with no halo, no rim and no shape to cut out. Done here, not in the browser, so the link that is
// stored is the finished picture and nothing depends on a tab staying open.
import { decode, encode } from "fast-png";

/** Below this darkness a pixel is paper: 5 percent, the tooth of the sheet. */
const PAPER = 0.05;

/** A channel's value at the 85th percentile of the visible pixels: line art is mostly paper. */
function paperChannel(rgba: Uint8Array, channel: number): number {
  const histogram = new Uint32Array(256);
  let visible = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if ((rgba[i + 3] ?? 0) < 40) continue;
    const v = rgba[i + channel] ?? 0;
    histogram[v] = (histogram[v] ?? 0) + 1;
    visible++;
  }
  let seen = 0;
  for (let v = 0; v < 256; v++) {
    seen += histogram[v] ?? 0;
    if (seen >= visible * 0.85) return Math.max(v, 128);
  }
  return 255;
}

/**
 * Converts RGBA pixels in place: every pixel becomes black ink at its own darkness, measured
 * against the picture's paper (found from the picture when not given).
 */
export function inkToAlpha(
  rgba: Uint8Array,
  paper: readonly [number, number, number] = [
    paperChannel(rgba, 0),
    paperChannel(rgba, 1),
    paperChannel(rgba, 2),
  ],
): void {
  const [pr, pg, pb] = paper;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const a = rgba[i + 3] ?? 0;
    if (a === 0) continue;
    const lightest = Math.min(
      (rgba[i] ?? 0) / pr,
      (rgba[i + 1] ?? 0) / pg,
      (rgba[i + 2] ?? 0) / pb,
      1,
    );
    const dark = 1 - lightest;
    const ink = dark <= PAPER ? 0 : Math.min(1, ((dark - PAPER) / (1 - PAPER)) ** 0.8);
    rgba[i] = 0;
    rgba[i + 1] = 0;
    rgba[i + 2] = 0;
    rgba[i + 3] = Math.round(a * ink);
  }
}

/** A PNG's pixels as 8-bit RGBA, whatever channels and depth it was written with. */
function toRgba(png: ReturnType<typeof decode>): Uint8Array {
  const { width, height, channels, depth, data } = png;
  const out = new Uint8Array(width * height * 4);
  const shift = depth === 16 ? 8 : 0;
  for (let p = 0; p < width * height; p++) {
    const at = (c: number) => ((data[p * channels + c] ?? 0) as number) >> shift;
    if (channels >= 3) {
      out[p * 4] = at(0);
      out[p * 4 + 1] = at(1);
      out[p * 4 + 2] = at(2);
      out[p * 4 + 3] = channels === 4 ? at(3) : 255;
    } else {
      const v = at(0);
      out[p * 4] = out[p * 4 + 1] = out[p * 4 + 2] = v;
      out[p * 4 + 3] = channels === 2 ? at(1) : 255;
    }
  }
  return out;
}

/**
 * A PNG with its paper taken away: black ink alone on a transparent ground, as a PNG. The ink is
 * neutral black, so the color channels carry nothing and are not stored: the picture is written as
 * gray and alpha, which is the same picture in a ninth of the bytes (299 KB where RGBA was 2.6 MB
 * for one engraving), so a page can carry it. Every browser draws it, and `invert` turns it to
 * white lines on a dark page as it would an RGBA one.
 */
export function cleanInkPng(bytes: Uint8Array): Uint8Array {
  const png = decode(bytes);
  const rgba = toRgba(png);
  inkToAlpha(rgba);
  const pixels = png.width * png.height;
  const grayAlpha = new Uint8Array(pixels * 2);
  for (let p = 0; p < pixels; p++) grayAlpha[p * 2 + 1] = rgba[p * 4 + 3] ?? 0;
  return encode(
    { width: png.width, height: png.height, data: grayAlpha, channels: 2, depth: 8 },
    { zlib: { level: 9 } },
  );
}
