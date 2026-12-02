import { CardTitle, ChevronGlyph, cn, focusRing, Geometry, HStack, Spacer, Text } from "@ws/ui";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * One peek: a card whose title is a link stretched over the whole of it to the sheet with the
 * rest, a count after the title where it lists, the chevron that says it opens, and one line
 * beneath, cut short where it runs over. An action, where there is one, holds the card's leading
 * foot, raised above the link so a press on it does its own work. With an `image`, the record's
 * own picture is the card's backdrop, darkened at the head and the foot as the public tile
 * darkens it, and the words are white on it. `large` is a whole community as one card, its name
 * in the title at the foot over its picture or, without one, its own tone and pattern. Your
 * community on Physical draws it.
 */
export function Peek({
  href,
  title,
  count,
  line,
  action,
  image,
  large = false,
}: {
  href: string;
  title: string;
  count?: number;
  line: string;
  action?: ReactNode;
  image?: string | null | undefined;
  large?: boolean;
}) {
  const ink = image || large ? "on-tile" : undefined;
  return (
    <div
      className={cn(
        "group relative isolate flex min-w-0 flex-col gap-xs rounded-card p-md",
        large && "min-h-figure-section justify-end",
        // Over a picture or its own pattern the backdrop is the whole surface, as a community's
        // tile is: no card's border, rim or fill, whose gray showed through as a ring round it.
        ink ? "overflow-hidden" : "card-surface hover:border-hairline-2",
      )}
    >
      {image ? (
        <Geometry seed={title} tone="indigo" intensity="fill" plain backdrop={image} />
      ) : large ? (
        <Geometry seed={href} intensity="fill" />
      ) : null}
      <HStack spacing="xs">
        <CardTitle
          className="min-w-0 truncate"
          {...(large ? { font: "title" as const } : {})}
          {...(ink ? { color: ink } : {})}
        >
          <Link
            href={href}
            className={cn("after:absolute after:inset-0 after:rounded-card", focusRing)}
          >
            {title}
          </Link>
        </CardTitle>
        <Spacer />
        {count !== undefined ? (
          <Text as="span" font="subhead" color={ink ?? "tertiary"} className="tabular-nums">
            {count}
          </Text>
        ) : null}
        <ChevronGlyph direction="right" color={ink ?? "tertiary"} className="shrink-0" />
      </HStack>
      <Text font="subhead" color={ink ?? "secondary"} className="truncate">
        {line}
      </Text>
      {action ? (
        <div className={cn("relative z-raised self-start pt-xs", !large && "mt-auto")}>
          {action}
        </div>
      ) : null}
    </div>
  );
}
