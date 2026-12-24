import Image from "next/image";
import { type Arrangement, pair, type Render, reading, type Sizes, suite } from "../lib/devices";
import ipadHome from "./renders/ipad-home.webp";
import ipadSura from "./renders/ipad-sura.webp";
import phoneHome from "./renders/phone-home.webp";
import phoneInHand from "./renders/phone-in-hand.webp";
import phoneSura from "./renders/phone-sura.webp";

const FILES = {
  "ipad-home": ipadHome,
  "ipad-sura": ipadSura,
  "phone-home": phoneHome,
  "phone-in-hand": phoneInHand,
  "phone-sura": phoneSura,
} satisfies Record<Render, unknown>;
const SIZES: Sizes = FILES;

/**
 * The app's renders laid on one grid (`lib/devices.ts`), each cut from its white ground so the
 * page's own color and backdrop show around it, in light and dark. The stage is as wide as its
 * column, up to `max` rem, and as tall as the grid; each picture is hinted to the browser at the
 * share of the stage it fills, so a phone never downloads the iPad at the column's width. At the
 * top of a page (`lead`) the first is preloaded and the rest load at once, never lazily.
 */
function Stage({
  arrangement: { grid, items },
  max,
  lead = false,
}: {
  arrangement: Arrangement;
  max: number;
  lead?: boolean;
}) {
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  return (
    <div className="relative w-full" style={{ aspectRatio: `${grid.w} / ${grid.h}` }}>
      {items.map((item, i) => {
        const share = item.w / grid.w;
        return (
          <Image
            key={item.render}
            src={FILES[item.render]}
            alt={item.alt}
            {...(lead
              ? i === 0
                ? { preload: true, fetchPriority: "high" as const }
                : { loading: "eager" as const }
              : {})}
            sizes={`(min-width: ${max}rem) ${Math.ceil(share * max)}rem, ${Math.ceil(share * 100)}vw`}
            className="absolute h-auto select-none"
            style={{
              left: pct(item.x, grid.w),
              top: pct(item.y, grid.h),
              width: pct(item.w, grid.w),
            }}
            draggable={false}
          />
        );
      })}
    </div>
  );
}

/** The iPad's home between two iPhones, across the column: the home's hero and the Apps page. */
export function SuiteDevices({ max = 75, lead = false }: { max?: number; lead?: boolean }) {
  return <Stage arrangement={suite(SIZES)} max={max} lead={lead} />;
}

/** The iPad open to a sura and the iPhone in a hand, beside words: the home's app section. */
export function PairDevices() {
  return <Stage arrangement={pair(SIZES)} max={36} />;
}

/** The iPad and the iPhone at a sura, small beside the app's words: the Apps page's. */
export function ReadingDevices() {
  return <Stage arrangement={reading(SIZES)} max={27} lead />;
}
