import type { ElementType } from "react";
import { Button, ButtonLink } from "./button.tsx";
import { UI_COPY } from "./copy.ts";
import { ChevronGlyph } from "./icons.tsx";
import { LinkElement } from "./link.tsx";
import { HStack } from "./stack.tsx";
import { Text } from "./text.tsx";

/**
 * Bounded results, one page at a time, across the width they page: Previous at the leading end,
 * Next at the trailing end, and the page between them, with the number of pages when it is known.
 * Both directions keep their place when unavailable.
 */
export function Pagination({
  as,
  label = UI_COPY.resultsPages,
  page,
  pages,
  says = UI_COPY.page(page, pages),
  previous,
  next,
}: {
  /** The link element, where it is not the provider's router link. */
  as?: ElementType;
  label?: string;
  page: number;
  /** How many pages there are, when the list knows its length. */
  pages?: number | undefined;
  /** Between the steps, where they are not pages of a list: "5 of 114". */
  says?: string;
  previous?: string | null | undefined;
  next?: string | null | undefined;
}) {
  /* A page change keeps the scroll where it is, which the router's link alone is told. */
  const step = (href: string | null | undefined, label: string, back: boolean) =>
    href ? (
      <ButtonLink as={as ?? LinkElement} href={href} scroll={false}>
        {back ? <ChevronGlyph direction="back" aria-hidden /> : null}
        {label}
        {back ? null : <ChevronGlyph aria-hidden />}
      </ButtonLink>
    ) : (
      <Button disabled>
        {back ? <ChevronGlyph direction="back" aria-hidden /> : null}
        {label}
        {back ? null : <ChevronGlyph aria-hidden />}
      </Button>
    );
  return (
    <HStack as="nav" aria-label={label} spacing="sm" className="w-full justify-between">
      {step(previous, UI_COPY.previous, true)}
      <Text as="span" font="caption" color="secondary" aria-live="polite" className="tabular-nums">
        {says}
      </Text>
      {step(next, UI_COPY.next, false)}
    </HStack>
  );
}
