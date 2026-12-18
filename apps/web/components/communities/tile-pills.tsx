import { CalendarGlyph, CheckSeal, ChevronGlyph, LocationGlyph, PersonGlyph, Text } from "@ws/ui";
import { REACH_OUT, VICINITY_PLACES, YOUR_COMMUNITY } from "../../content/communities";

/**
 * A count's pill, compact, light and in the secondary ink: the glyph and its number, held close.
 */
const COUNT =
  "bar-float count-ink inline-flex h-icon-md items-center gap-xs rounded-pill px-xs font-light";
/** A vicinity's places, a count at the mark's inset, since its words are longer than a figure. */
const PLACES =
  "bar-float count-ink inline-flex h-icon-md items-center rounded-pill px-sm font-light";
/** The mark's pill, a count's a step more prominent: the regular weight in the first ink. */
const MARK =
  "bar-float mark-ink inline-flex h-icon-md items-center gap-xs rounded-pill px-sm font-normal";

/**
 * A tile's mark, at its foot's trailing end: the check seal and Selected on the reader's own
 * community, Nearby on one within a drive, as the counts are drawn and a step stronger; nothing
 * otherwise.
 */
export function TileMark({
  near = false,
  yours = false,
  led = false,
}: {
  near?: boolean;
  yours?: boolean;
  /** A chevron follows it, which takes the corner in its place. */
  led?: boolean;
}) {
  if (!yours && !near) return null;
  return (
    <Text as="span" font="caption" className={`${MARK} -mb-xs ${led ? "" : "-me-xs"}`}>
      {yours ? <CheckSeal label={YOUR_COMMUNITY.title} className="count-glyph" /> : null}
      {yours ? YOUR_COMMUNITY.selected : YOUR_COMMUNITY.near}
    </Text>
  );
}

/**
 * The chevron in a tile's bottom trailing corner, after its mark, drawn as a count is: it says the
 * tile opens, where tiles stand as a page's few choices (a vicinity's communities).
 */
export function TileChevron() {
  return (
    <Text as="span" font="caption" aria-hidden className={`${COUNT} -me-xs -mb-xs`}>
      <ChevronGlyph className="count-glyph" />
    </Text>
  );
}

/**
 * How many communities a vicinity's tile holds, at its foot's leading end across from the mark:
 * drawn as a count is, at the mark's inset, pulled into the corner as the mark is.
 */
export function TilePlaces({ count }: { count: number }) {
  return (
    <Text as="span" font="caption" className={`${PLACES} -ms-xs -mb-xs`}>
      {VICINITY_PLACES(count)}
    </Text>
  );
}

/**
 * A tile's counts, a row of their own at its top's trailing end, above its name and where it is: how many places, how many
 * people to reach and how many gatherings, each a glyph and its count in a small pill of the
 * floating glass. A tile with none of them says Reach out, so every tile carries the same row. When it meets is on its page, not here.
 */
export function TilePills({
  people = 0,
  events = 0,
  places = 0,
}: {
  people?: number;
  events?: number;
  places?: number;
}) {
  if (!places && !people && !events)
    return (
      <Text as="span" font="caption" className={`${COUNT} -me-xs -mt-xs self-end`}>
        {REACH_OUT}
      </Text>
    );
  return (
    // Drawn up into the tile's corner, a step closer to its edges than the name stands.
    <div className="-me-xs -mt-xs flex flex-wrap items-center justify-end gap-xs self-stretch">
      {places || people || events ? (
        <>
          {places ? (
            <Text as="span" font="caption" className={`${COUNT} tabular-nums`}>
              <LocationGlyph aria-hidden className="count-glyph" />
              <span className="sr-only">Places: </span>
              {places}
            </Text>
          ) : null}
          {people ? (
            <Text as="span" font="caption" className={`${COUNT} tabular-nums`}>
              <PersonGlyph aria-hidden className="count-glyph" />
              <span className="sr-only">People to reach: </span>
              {people}
            </Text>
          ) : null}
          {events ? (
            <Text as="span" font="caption" className={`${COUNT} tabular-nums`}>
              <CalendarGlyph aria-hidden className="count-glyph" />
              <span className="sr-only">Gatherings: </span>
              {events}
            </Text>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
