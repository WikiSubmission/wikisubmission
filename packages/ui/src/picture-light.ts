/**
 * How light a picture is where words stand on it, and the shade that keeps white words legible
 * there. The site's tile (`BackdropImage`) and the app's card (`CommunityCard`) measure the band
 * under a card's name the same way: the mean relative luminance of its pixels, 0 for black to 1
 * for white, as WCAG weighs the channels.
 */

/** One sRGB channel, 0 to 255, as linear light. */
export const linearLight = (channel: number): number => {
  const v = channel / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** The mean relative luminance of RGBA bytes, as a canvas gives them; 0 for none. */
export function meanLight(rgba: ArrayLike<number>): number {
  const pixels = Math.floor(rgba.length / 4);
  if (pixels === 0) return 0;
  let sum = 0;
  for (let i = 0; i < pixels * 4; i += 4) {
    sum +=
      0.2126 * linearLight(rgba[i] ?? 0) +
      0.7152 * linearLight(rgba[i + 1] ?? 0) +
      0.0722 * linearLight(rgba[i + 2] ?? 0);
  }
  return sum / pixels;
}

/**
 * The share of a card's height each measured band covers: from its top, the name and the line
 * beneath it; from its foot, whatever stands there.
 */
export const BAND = 0.3;

/** The lightest a band may be once shaded, for white words on it to reach 4.5:1. */
const MOST_LIGHT = 1.05 / 4.5 - 0.05;

/** The shade's bounds: a floor so every picture in a set reads alike, a ceiling so it still shows. */
export const SHADE_FLOOR = 0.2;
export const SHADE_CEILING = 0.6;

/**
 * How dark the shade over a band is, 0 to 1, for a band of this light: enough to bring it to 4.5:1
 * under white words, held between the floor and the ceiling. A night sky takes the floor, a bright
 * noon sky the most.
 */
export function bandShade(light: number): number {
  if (!Number.isFinite(light) || light <= 0) return SHADE_FLOOR;
  const needed = 1 - MOST_LIGHT / light;
  return Math.min(SHADE_CEILING, Math.max(SHADE_FLOOR, needed));
}
