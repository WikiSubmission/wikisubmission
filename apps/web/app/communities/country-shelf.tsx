import type { GeometryTone } from "@ws/ui";
import { Shelf, Text, VStack } from "@ws/ui";
import { useId } from "react";
import { CommunityTile } from "../../components/communities/community-tile";
import { VicinityTile } from "../../components/communities/vicinity-tile";
import type { PublicCommunity, Vicinity } from "../../lib/communities";
import { listedPlaces } from "../../lib/communities/vicinities";
import { AllCommunities, LONG, type SheetArea } from "./all-communities";

/**
 * One row of places under an area, scrolling sideways. In a country's own area a row is a
 * country's, its name a group's heading (`titled`) where the area holds another beside it. An
 * area of many (the Middle East) is one row of every place in it, with no heading, each card
 * saying its country in place of its state (`named`). A long row ends on See all, the sheet of
 * every community opened on the row's area (`AllCommunities`).
 */
export function CountryShelf({
  name,
  rows,
  tone,
  titled = true,
  named = false,
  near,
  own,
  vicinities,
  area,
  areas,
}: {
  /** What the row holds, by name: a country, or the area where the row is all of it. */
  name: string;
  rows: PublicCommunity[];
  tone: GeometryTone;
  titled?: boolean;
  /** Each card says its country in place of its state, for an area of many countries. */
  named?: boolean;
  /** The places within a drive of the reader's city, by id, each marked so. */
  near?: ReadonlySet<string> | undefined;
  /** The reader's own community, chosen on their profile, whose tile carries the check seal. */
  own?: string | null | undefined;
  /** The wider places, under which the communities that name one stand as one tile. */
  vicinities: readonly Vicinity[];
  /** The area the row is in, which See all opens on, and every area for the sheet. */
  area: string;
  areas: readonly SheetArea[];
}) {
  const id = useId();
  const places = listedPlaces(rows, vicinities);
  return (
    <section {...(titled ? { "aria-labelledby": id } : { "aria-label": name })}>
      <VStack spacing="sm">
        {titled ? (
          <Text as="h3" id={id} font="label">
            {name}
          </Text>
        ) : null}
        <Shelf label={name} size="extraLarge">
          {places.map((p) =>
            p.kind === "vicinity" ? (
              <VicinityTile
                key={p.vicinity.id}
                vicinity={p.vicinity}
                members={p.members}
                tone={tone}
                near={p.members.some((c) => near?.has(c.id))}
                yours={p.members.some((c) => c.id === own)}
              />
            ) : (
              <CommunityTile
                key={p.community.id}
                community={p.community}
                tone={tone}
                near={near?.has(p.community.id) ?? false}
                yours={p.community.id === own}
                named={named}
              />
            ),
          )}
        </Shelf>
        {places.length > LONG ? (
          <AllCommunities
            areas={areas}
            focus={area}
            vicinities={vicinities}
            near={near}
            own={own}
          />
        ) : null}
      </VStack>
    </section>
  );
}
