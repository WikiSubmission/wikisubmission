import { ChevronGlyph, cn, focusRing, NavLink, Text, TextLink, Tooltip } from "@ws/ui";
import type { ReactNode } from "react";
import type { PublicCommunity } from "../../lib/communities";
import { areaSummary, placed } from "../../lib/communities/summary";
import { countryName } from "../../lib/communities/time";

/**
 * An area's sentence (`areaSummary`) as a page sets it: its words, with "N more", the communities
 * it does not name, a link to the area's own page where it has one.
 */
export function AreaSentence({
  communities,
  country,
  href,
}: {
  communities: readonly Pick<PublicCommunity, "name" | "country">[];
  country: boolean;
  href?: string;
}) {
  const summary = areaSummary(
    communities.map((c) => (country ? c.name : placed(c.name, countryName(c.country)))),
  );
  if (!summary) return null;
  const { before, remaining } = summary;
  if (!remaining.length) return before;
  const more = `${remaining.length} more`;
  const names = remaining.join(", ");
  return (
    <>
      {before}
      <Tooltip inline label={names}>
        {href ? (
          <TextLink font="body" href={href} aria-description={names} className="whitespace-nowrap">
            {more}
          </TextLink>
        ) : (
          <span className="whitespace-nowrap">{more}</span>
        )}
      </Tooltip>
    </>
  );
}

/**
 * An area's title that folds its places away and opens them again, the accent chevron right
 * after its words (down while open, across while folded), as a `Disclosure` heading sets its own:
 * on the home page, where an area's places fold. The communities' own page links its titles
 * instead (`AreaTitle`). `controls` names what it folds. `summary`, the area in one plain sentence (`AreaSentence`), stands
 * close beneath the title, outside its button, and stays while the area is folded.
 */
export function FoldTitle({
  as = "h2",
  id,
  controls,
  open,
  onToggle,
  summary,
  children,
}: {
  as?: "h2" | "h3";
  id: string;
  controls: string;
  open: boolean;
  onToggle: () => void;
  summary?: ReactNode;
  children: ReactNode;
}) {
  const title = (
    <Text as={as} id={id} font="title">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={controls}
        onClick={onToggle}
        className={cn(
          "inline-flex max-w-full items-center gap-sm rounded-control text-start",
          focusRing,
        )}
      >
        <span className="min-w-0">{children}</span>
        <ChevronGlyph
          direction={open ? "down" : "right"}
          color="accent"
          className="heading-chevron shrink-0"
          aria-hidden
        />
      </button>
    </Text>
  );
  if (!summary) return title;
  return (
    <div>
      {title}
      <Text as="div" font="body" color="secondary" weight="light" width="reading">
        {summary}
      </Text>
    </div>
  );
}

/**
 * An area's title on the communities' own page, where every area stands open: a link to the
 * area's page, the chevron right after its words pointing forward in the second ink, as a heading
 * that leads on. An area with no page of its own (Recently listed) is its words alone. `summary`
 * stands close beneath, outside the link.
 */
export function AreaTitle({
  id,
  href,
  summary,
  children,
}: {
  id: string;
  href?: string;
  summary?: ReactNode;
  children: ReactNode;
}) {
  const title = (
    <Text as="h2" id={id} font="title">
      {href ? (
        <NavLink
          href={href}
          font="title"
          color="primary"
          // As every heading that leads on: the chevron a small step after the last word, on its line.
          className="inline-flex max-w-full items-baseline gap-xs rounded-control"
        >
          {children}
          <ChevronGlyph color="secondary" className="heading-chevron shrink-0" aria-hidden />
        </NavLink>
      ) : (
        children
      )}
    </Text>
  );
  if (!summary) return title;
  return (
    <div>
      {title}
      <Text as="div" font="body" color="secondary" weight="light" width="reading">
        {summary}
      </Text>
    </div>
  );
}
