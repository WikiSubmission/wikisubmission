import type { ReactNode } from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { Text } from "./text.tsx";

/**
 * The notes a page's marks point to, gathered at its foot above a hairline: each its numeral in
 * the third ink and its text in the second, in the subhead role, each anchored so a mark can
 * reach it and the note's numeral leads back to the mark.
 */
export function Footnotes({
  items,
  group = "fn",
  numbered = true,
  label = UI_COPY.footnotes,
  className,
}: {
  items: ReactNode[];
  group?: string;
  /** Standalone notes use a ± mark without a link back to a citation. */
  numbered?: boolean;
  label?: string;
  className?: string;
}) {
  if (!items.length) return null;
  const List = numbered ? "ol" : "ul";
  return (
    <section aria-label={label} className={cn("border-hairline-1 border-t pt-md", className)}>
      <List className="flex flex-col gap-xs">
        {items.map((item, i) => {
          const n = i + 1;
          if (!numbered) {
            return (
              <Text
                as="li"
                key={n}
                font="caption"
                weight="light"
                color="secondary"
                width="reading"
                className="flex items-baseline gap-xs text-pretty"
              >
                <span aria-hidden>±</span>
                <span>{item}</span>
              </Text>
            );
          }
          return (
            <li key={n} id={`${group}-${n}`} className="flex gap-sm scroll-mt-hit-lg">
              <Text
                as="a"
                href={`#${group}ref-${n}`}
                font="subhead"
                color="tertiary"
                aria-label={UI_COPY.backToFootnote(n)}
                className={cn(
                  "w-icon-md shrink-0 rounded-control text-end tabular-nums hover:text-ink-1",
                  focusRing,
                )}
              >
                {n}
              </Text>
              <Text as="span" font="subhead">
                {item}
              </Text>
            </li>
          );
        })}
      </List>
    </section>
  );
}
