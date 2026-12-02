import { Card, CardLink, ChevronGlyph, HStack, Metric } from "@ws/ui";

/**
 * One figure a page leads with, on a card: the numeral in the page's own ink, shrinking to fit a
 * narrow card rather than cut off, and beneath it what it counts. A figure that needs someone is
 * the danger ink; no other color is spent on a figure. With `href` the whole card opens what it
 * counts, a chevron at its trailing foot saying so.
 */
export function Peak({
  value,
  note,
  danger = false,
  href,
}: {
  value: string;
  note: string;
  /** The figure says something is wrong. */
  danger?: boolean;
  href?: string;
}) {
  const body = (
    <>
      <HStack spacing="xs" alignment="bottom">
        <Metric value={value} note={note} danger={danger} />
        {href ? <ChevronGlyph aria-hidden color="tertiary" className="ms-auto shrink-0" /> : null}
      </HStack>
    </>
  );
  const tile = "flex min-w-0 flex-col gap-xs";
  return href ? (
    <CardLink href={href} className={tile}>
      {body}
    </CardLink>
  ) : (
    <Card className={tile}>{body}</Card>
  );
}
