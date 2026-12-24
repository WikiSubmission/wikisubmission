import { ChevronGlyph, NavLink, Text, TextLink, Tooltip } from "@ws/ui";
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
