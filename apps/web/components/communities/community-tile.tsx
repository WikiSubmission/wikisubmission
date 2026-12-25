import { type GeometryTone, OpenMark, Pill, Text, TileLink, VStack } from "@ws/ui";
import { YOUR_COMMUNITY } from "../../content/communities";
import type { PublicCommunity } from "../../lib/communities";
import { cityOf, stateOf } from "../../lib/communities/labels";
import { countryName } from "../../lib/communities/time";
import { TileMark, TilePills } from "./tile-pills";

/**
 * A community as a door, arranged as the app's tile (`CommunityCard`): at the top its city with its
 * counts in a row of their own above them (`TilePills`), the name free to run to a second line; at the foot's trailing end its mark (`TileMark`): the seal and Selected
 * where it is the reader's own (`yours`), Nearby where it is within a drive of the reader's city
 * (`near`). On its picture where it has one
 * (the plain system fill until it loads), and otherwise a plain card with no pattern. Beneath the
 * city, its state, or its country (`named`) in an area of many countries, where the state alone
 * would not say which country it is in.
 */
export function CommunityTile({
  community: c,
  tone,
  near = false,
  yours = false,
  foot = true,
  named = false,
  leads = false,
}: {
  community: PublicCommunity;
  tone: GeometryTone;
  near?: boolean;
  yours?: boolean;
  /** Its foot's mark; off in a grid two to a row, too narrow to hold it (`AllCommunities`). */
  foot?: boolean;
  /** Its country in place of its state, for an area of many countries (Europe). */
  named?: boolean;
  /** A chevron in its bottom trailing corner, after its mark: on a vicinity's page, where it says the tile opens. */
  leads?: boolean;
}) {
  const place = named ? countryName(c.country) : stateOf(c);
  return (
    <TileLink
      href={`/communities/${c.id}`}
      seed={`community-${c.id}`}
      tone={tone}
      intensity={c.image_url ? "fill" : "line"}
      plain
      backdrop={c.image_url || undefined}
      soften
      className="flex aspect-gallery flex-col justify-between"
    >
      {/* Its counts in a row of their own at the top's trailing end, then the name and where it is. */}
      <VStack spacing="xs" className="min-w-0">
        <TilePills places={c.locationCount} people={c.contactCount} events={c.meetups.length} />
        {/* Where it is held close under its name, in a lighter weight and the secondary ink, as one title. */}
        <span className="flex flex-col">
          <Text as="span" font="heading" className="text-balance hyphens-none">
            {cityOf(c)}
          </Text>
          {place ? (
            <Text as="span" font="subhead" color="secondary" className="tile-secondary font-light">
              {place}
            </Text>
          ) : null}
        </span>
      </VStack>
      {/* Selected or Nearby at the foot's trailing end. */}
      {foot ? (
        <div className="flex items-center justify-end gap-xs">
          <TileMark near={near} yours={yours} led={leads} />
          {leads ? <OpenMark className="-me-xs -mb-xs" /> : null}
        </div>
      ) : null}
    </TileLink>
  );
}

/**
 * The mark of a community within a drive of the reader's city in a list, as the app's
 * `NearYouPill`: the caption in capitals, semibold, in the accent on its wash, a capsule a line
 * tall. Over a tile's picture the tile sets it on the floating glass instead.
 */
export function NearYou() {
  return (
    <Pill tone="wash" size="small" className="shrink-0 font-semibold uppercase">
      {YOUR_COMMUNITY.near}
    </Pill>
  );
}
