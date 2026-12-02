/*
 * Where the app's renders stand in each picture of them, on the picture's own grid. One layout
 * for the page (`components/devices.tsx`) and the link preview's card (`lib/meta/card.tsx`), so the
 * two never part. Each render is a cut-out on a transparent ground, kept in `components/renders/`.
 */

export const RENDERS = [
  "ipad-home",
  "ipad-sura",
  "phone-home",
  "phone-in-hand",
  "phone-sura",
] as const;
export type Render = (typeof RENDERS)[number];

/** A render's size in pixels, as its file has it; only the proportion is read. */
export type Sizes = Record<Render, { width: number; height: number }>;

export interface Placed {
  render: Render;
  alt: string;
  /** Left and top on the grid, and the width; the height follows the render. */
  x: number;
  y: number;
  w: number;
}

export interface Arrangement {
  grid: { w: number; h: number };
  /** Back to front. */
  items: Placed[];
}

const heightOf = (size: { width: number; height: number }, w: number) =>
  (w * size.height) / size.width;

/**
 * The iPad's home in the middle with an iPhone either side in front of it, each turned toward it:
 * the home on the left and a sura open on the right. The hero's, the Apps page's and its card's.
 */
export function suite(sizes: Sizes): Arrangement {
  const pad = { w: 620, x: 290 };
  const phone = { w: 270, inset: 150 };
  const grid = { w: 1200, h: Math.round(heightOf(sizes["ipad-home"], pad.w) + 40) };
  const top = grid.h - heightOf(sizes["phone-home"], phone.w);
  return {
    grid,
    items: [
      { render: "ipad-home", alt: "The app's home on iPad", x: pad.x, y: 0, w: pad.w },
      { render: "phone-home", alt: "The app's home on iPhone", x: phone.inset, y: top, w: phone.w },
      {
        render: "phone-sura",
        alt: "A sura open on iPhone",
        x: grid.w - phone.inset - phone.w,
        y: top,
        w: phone.w,
      },
    ],
  };
}

/** The iPad open to a sura, turned, and the iPhone in a hand before it: the home's app section. */
export function pair(sizes: Sizes): Arrangement {
  const pad = { w: 560 };
  const hand = { w: 420, x: 400 };
  const handH = heightOf(sizes["phone-in-hand"], hand.w);
  const grid = {
    w: hand.x + hand.w,
    h: Math.round(Math.max(heightOf(sizes["ipad-sura"], pad.w), handH + 120)),
  };
  return {
    grid,
    items: [
      { render: "ipad-sura", alt: "A sura open on iPad", x: 0, y: 0, w: pad.w },
      {
        render: "phone-in-hand",
        alt: "The app's home on an iPhone held in a hand",
        x: hand.x,
        y: grid.h - handH,
        w: hand.w,
      },
    ],
  };
}

/**
 * The iPad turned and open to a sura, and the iPhone at a sura before it at its foot: the
 * Apps page's, small beside the app's words.
 */
export function reading(sizes: Sizes): Arrangement {
  const pad = { w: 520 };
  const phone = { w: 230, x: 400 };
  const padH = heightOf(sizes["ipad-sura"], pad.w);
  const grid = { w: phone.x + phone.w, h: Math.round(padH + 30) };
  return {
    grid,
    items: [
      { render: "ipad-sura", alt: "A sura open on iPad", x: 0, y: 0, w: pad.w },
      {
        render: "phone-sura",
        alt: "A sura open on iPhone",
        x: phone.x,
        y: grid.h - heightOf(sizes["phone-sura"], phone.w),
        w: phone.w,
      },
    ],
  };
}
