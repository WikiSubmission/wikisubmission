"use client";

import { Text, TileLink } from "@ws/ui";
import type { PublicCommunity } from "../../lib/communities";
import { cityOf } from "../../lib/communities/labels";
import { type AreaGroup, countryNear, homePlaces } from "../../lib/communities/near";
import { countryName } from "../../lib/communities/time";
import { useHere } from "../../lib/communities/use-here";
import { useViewpoint } from "../../lib/communities/use-viewpoint";

type Place = Pick<
  PublicCommunity,
  "id" | "area" | "country" | "latitude" | "longitude" | "name" | "locality" | "image_url"
>;

export function CommunitiesNear({
  areas,
  areaCountries,
}: {
  areas: AreaGroup<Place>[];
  areaCountries: ReadonlyArray<{ id: string; countries: readonly string[] }>;
}) {
  const { here: kept, signedIn, own, country } = useViewpoint();
  const here = useHere(kept, signedIn);
  const places = homePlaces(areas, areaCountries, {
    here,
    own,
    country: countryNear(
      areas.flatMap((g) => g.rows),
      here,
      country,
    ),
  });
  return (
    <div className="home-places flex items-center justify-center gap-sm py-md">
      {places.map((c) => (
        <TileLink
          key={c.id}
          href={`/communities/${c.id}`}
          seed={`community-${c.id}`}
          plain
          backdrop={c.image_url || undefined}
          soften
          className="min-w-0 flex-col justify-end"
        >
          <Text as="span" font="label" className="text-balance">
            {cityOf(c)}
          </Text>
          <Text as="span" font="subhead" color="secondary" className="tile-secondary">
            {countryName(c.country)}
          </Text>
        </TileLink>
      ))}
    </div>
  );
}
