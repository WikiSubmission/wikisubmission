import type { CSSProperties } from "react";
import { cn } from "./cn.ts";
import { initial } from "./format.ts";
import { geometryFor } from "./geometry-seed.ts";

const SIZE = {
  /** 24, beside a bar glyph or in a table row. */
  small: "size-icon-lg text-caption",
  /** 32, in a list row. */
  regular: "size-hit-sm text-label-sm",
  /** 44, at the head of a card or a page. */
  large: "size-hit text-label",
  /** 96, the person themselves on a page of people. */
  extraLarge: "size-figure-card text-title",
  /** The whole of a tile that gives it its shape: a `PickTile`. */
  fill: "size-full rounded-none text-title",
} as const;

export interface AvatarProps {
  /** The name the account goes by. Its first letter stands in when there is no picture. */
  name: string;
  /**
   * The person's picture: the one they chose, else the provider's. Absent or broken falls back to
   * the letter beneath it.
   */
  src?: string | null;
  size?: keyof typeof SIZE;
  className?: string;
}

/**
 * The person, as a circle: their picture over a monogram, the way Contacts draws one.
 * The monogram is the first letter of their name in bold white on a tile tone the name picks, with the tile's
 * sheen, so the same person is always the same color and two people side by side rarely match.
 * The name always sits beside it, so the circle carries no text for a screen reader. The
 * monogram is the layer beneath, so a picture that fails to load uncovers it without a round trip.
 */
export function Avatar({ name, src, size = "regular", className }: AvatarProps) {
  const { tone } = geometryFor(name);
  return (
    <span
      aria-hidden
      className={cn(
        "avatar relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-pill font-semibold text-accent-ink",
        SIZE[size],
        className,
      )}
      style={{ "--avatar-tone": `var(--color-tile-${tone})` } as CSSProperties}
    >
      <span className="tabular-nums">{initial(name)}</span>
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
    </span>
  );
}
