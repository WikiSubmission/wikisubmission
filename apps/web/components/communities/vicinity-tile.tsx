import { type GeometryTone, Text, TileLink, VStack } from "@ws/ui";
import type { PublicCommunity, Vicinity } from "../../lib/communities";
import { vicinityHref, vicinityWhere } from "../../lib/communities/vicinities";
import { TileMark, TilePills, TilePlaces } from "./tile-pills";

/**
 * A vicinity as a door, set as a community's tile is (`CommunityTile`): at the top its name with
 * where its places are beneath (`vicinityWhere`: "Los Angeles and Orange County, CA"), at the foot
 * its pills (`TilePills`) counting what all of them list, on its own picture, else the first any of
 * them has. It
 * opens the vicinity's page, where each place stands as its own card, so no one of them reads as
 * the place a reader belongs to. A vicinity of one place so far opens that place itself.
 */
export function VicinityTile({
  vicinity,
  members,
  tone,
  near = false,
  yours = false,
  foot = true,
}: {
  vicinity: Vicinity;
  members: PublicCommunity[];
  tone: GeometryTone;
  near?: boolean;
  yours?: boolean;
  /** Its foot's pills; off in a grid two to a row, too narrow to hold them (`AllCommunities`). */
  foot?: boolean;
}) {
  // Its own picture, else the first any of its places has.
  const picture = vicinity.image_url || members.find((c) => c.image_url)?.image_url;
  const [only] = members.length === 1 ? members : [];
  return (
    <TileLink
      href={only ? `/communities/${only.id}` : vicinityHref(vicinity.id)}
      seed={`vicinity-${vicinity.id}`}
      tone={tone}
      intensity={picture ? "fill" : "line"}
      plain
      backdrop={picture || undefined}
      soften
      className="flex aspect-gallery flex-col justify-between"
    >
      {/* Its counts in a row of their own at the top's trailing end, then the name and where its places are. */}
      <VStack spacing="xs" className="min-w-0">
        <TilePills
          places={members.reduce((n, c) => n + c.locationCount, 0)}
          people={members.reduce((n, c) => n + c.contactCount, 0)}
          events={members.reduce((n, c) => n + c.meetups.length, 0)}
        />
        {/* Where its places are held close under its name, in a lighter weight and the secondary ink, as one title. */}
        <span className="flex flex-col">
          <Text as="span" font="heading" className="text-balance hyphens-none">
            {vicinity.title}
          </Text>
          <Text as="span" font="subhead" color="secondary" className="tile-secondary font-light">
            {vicinityWhere(members)}
          </Text>
        </span>
      </VStack>
      {/* How many places it holds at the foot's leading end, Selected or Nearby at its trailing
          end, both on one line. */}
      {foot ? (
        <div className="flex items-end justify-between gap-xs">
          {only ? <span /> : <TilePlaces count={members.length} />}
          <TileMark near={near} yours={yours} />
        </div>
      ) : null}
    </TileLink>
  );
}
