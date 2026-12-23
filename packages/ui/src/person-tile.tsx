import type { ComponentProps, ElementType } from "react";
import { Avatar } from "./avatar.tsx";
import { cn, focusRing } from "./cn.ts";
import { LinkElement } from "./link.tsx";

export type PersonTileProps<T extends ElementType = "button"> = {
  /** The element: a button that opens the person, or with an `href` the router's link. */
  as?: T;
  /** Their name, whose first letter stands in for a missing picture. */
  name: string;
  /** What the tile calls them, where it is shorter: their first name, as a page of people does. */
  shown?: string | undefined;
  /** Their picture, the one they chose or the provider's; their first letter shows without it. */
  avatar?: string | null | undefined;
  /** One line beneath the name: the role. */
  caption?: string | undefined;
  /** Where the person's page is: the tile is then the router's link. */
  href?: string | undefined;
  /** Every tile the picture's width, the name on up to two lines, so a shelf of them is evenly spaced. */
  even?: boolean | undefined;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "className" | "children">;

/**
 * A person on a page of people: the large picture over their name and one line beneath, centered
 * on each other. The tile is at least as wide as the picture and grows with a longer name to the
 * width of a section figure, past which the name is cut short, so a run of them wraps from the
 * leading edge without a name ending early. `even` holds every tile to the picture's width instead,
 * the name wrapping beneath, for a row that scrolls, where tiles of different widths stand unevenly
 * apart; there a name reaches into the gap on either side, so one long word stands whole.
 */
export function PersonTile<T extends ElementType = "button">({
  as,
  name,
  shown,
  avatar,
  caption,
  href,
  even = false,
  className,
  ...rest
}: PersonTileProps<T>) {
  const Tag = (as ?? (href !== undefined ? LinkElement : "button")) as ElementType;
  return (
    <Tag
      {...(Tag === "button" ? { type: "button" } : {})}
      {...(href !== undefined ? { href } : {})}
      className={cn(
        "swell flex flex-col items-center gap-sm rounded-card text-center",
        even ? "w-figure-card shrink-0" : "min-w-figure-card max-w-figure-section",
        focusRing,
        className,
      )}
      {...rest}
    >
      <Avatar name={name} src={avatar ?? null} size="extraLarge" />
      <span className="flex max-w-full flex-col items-center gap-xs">
        <span
          className={cn(
            "text-label text-ink-2",
            even ? "person-name line-clamp-2" : "max-w-full truncate",
          )}
        >
          {shown ?? name}
        </span>
        {caption ? <span className="text-subhead text-ink-2">{caption}</span> : null}
      </span>
    </Tag>
  );
}
