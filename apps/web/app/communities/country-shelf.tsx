import type { GeometryTone } from "@ws/ui";
import { Shelf, Text, VStack } from "@ws/ui";
import { CommunityTile } from "../../components/communities/community-tile";
import { VicinityTile } from "../../components/communities/vicinity-tile";
import type { PublicCommunity, Vicinity } from "../../lib/communities";
import { countryName } from "../../lib/communities/time";
import { listedPlaces } from "../../lib/communities/vicinities";
import { CountryAll, LONG } from "./country-all";

/**
 * One country's places under an area: its name as a group's heading (`titled`) wherever the area
 * is not one country's own (Europe) or holds another beside it, the places as a row that scrolls
 * sideways. A country's own area holding only its places shows the area's title alone over the row. A long row ends on how many it holds and See all.
 */
export function CountryShelf({
  country,
  rows,
  tone,
  titled = true,
  near,
  own,
  vicinities,
}: {
  country: string;
  rows: PublicCommunity[];
  tone: GeometryTone;
  titled?: boolean;
  /** The places within a drive of the reader's city, by id, each marked so. */
  near?: ReadonlySet<string> | undefined;
  /** The reader's own community, chosen on their profile, whose tile carries the check seal. */
  own?: string | null | undefined;
  /** The wider places, under which the communities that name one stand as one tile. */
  vicinities: readonly Vicinity[];
}) {
  const name = countryName(country) || "Elsewhere";
  const id = `country-${country || "none"}`;
  const places = listedPlaces(rows, vicinities);
  return (
    <section {...(titled ? { "aria-labelledby": id } : { "aria-label": name })}>
      <VStack spacing="sm">
        {titled ? (
          <Text as="h3" id={id} font="label">
            {name}
          </Text>
        ) : null}
        <Shelf label={name} size="large">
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
              />
            ),
          )}
        </Shelf>
        {places.length > LONG ? (
          <CountryAll
            name={name}
            rows={rows}
            tone={tone}
            vicinities={vicinities}
            near={near}
            own={own}
          />
        ) : null}
      </VStack>
    </section>
  );
}
