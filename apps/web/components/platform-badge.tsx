import { ArrowOutGlyph, BrandGlyph, cn, focusRing, Text } from "@ws/ui";

/**
 * The shape the Android and Discord buttons share, sized and edged to stand beside Apple's
 * badge: the hit height at three to one, a hairline in the ink round the page's tone.
 */
export const platformBadge = cn(
  "press inline-flex h-hit aspect-3/1 shrink-0 cursor-pointer items-center justify-center gap-xs rounded-control border px-sm border-ink-2 bg-page hover-tint",
  focusRing,
);

/** A platform's mark, its name, and a note beneath it, inside `platformBadge`. */
export function PlatformBadgeFace({
  brand,
  name,
  note,
  out = false,
}: {
  brand: "android" | "discord";
  name: string;
  note: string;
  /** The note followed by the arrow out, for a button that leaves the site. */
  out?: boolean;
}) {
  return (
    <>
      <BrandGlyph brand={brand} color="primary" className="size-hit-sm" />
      <span className="flex flex-col items-start">
        <Text as="span" font="lead" className="leading-none" color="primary">
          {name}
        </Text>
        <Text
          as="span"
          font="badge"
          color="secondary"
          className="inline-flex items-center gap-xs whitespace-nowrap"
        >
          {note}
          {out ? <ArrowOutGlyph aria-hidden className="size-icon-sm" /> : null}
        </Text>
      </span>
    </>
  );
}
