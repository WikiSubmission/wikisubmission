"use client";

import { Chip, ChipGroup, Shelf, Text, TileLink, VStack } from "@ws/ui";
import { useState } from "react";
import { TilePills } from "../../components/communities/tile-pills";
import type { PublicCommunity } from "../../lib/communities";
import { cityOf } from "../../lib/communities/labels";
import { type AreaGroup, countryNear, homePlaces } from "../../lib/communities/near";
import { countryName } from "../../lib/communities/time";
import { useHere } from "../../lib/communities/use-here";
import { useViewpoint } from "../../lib/communities/use-viewpoint";

type Place = Pick<
  PublicCommunity,
  | "id"
  | "area"
  | "country"
  | "latitude"
  | "longitude"
  | "name"
  | "locality"
  | "image_url"
  | "contactCount"
  | "locationCount"
> & { events: number };

export function CommunitiesNear({
  areas,
  areaCountries,
}: {
  areas: (AreaGroup<Place> & { title: string })[];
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
  const [area, setArea] = useState<string | null>(null);
  const active = areas.find((group) => group.area === area);
  const shown = active ? places.filter((c) => c.area === active.area) : places;
  const mosaic = shown.length > 4;
  return (
    <VStack spacing="md">
      {areas.length > 1 ? (
        <ChipGroup label="Community areas" scroll>
          <Chip selected={!active} onClick={() => setArea(null)}>
            All
          </Chip>
          {areas.map((group) => (
            <Chip
              key={group.area}
              count={group.rows.length}
              selected={group === active}
              onClick={() => setArea(group.area)}
            >
              {group.title}
            </Chip>
          ))}
        </ChipGroup>
      ) : null}
      <Shelf
        key={active ? active.area : "all-areas"}
        label={active?.title ?? "Communities"}
        size="large"
        rows={mosaic ? 2 : 1}
        flow="column"
        cards
        className="home-places"
      >
        {shown.map((c, i) => {
          // A tall picture, then two wide ones. A final picture on its own gets both rows.
          const tall = !mosaic || i % 3 === 0 || (i === shown.length - 1 && i % 3 === 1);
          return (
            <TileLink
              key={c.id}
              href={`/communities/${c.id}`}
              seed={`community-${c.id}`}
              plain
              backdrop={c.image_url || undefined}
              soften
              className={tall ? "row-span-2 flex-col justify-between" : "flex-col justify-end"}
            >
              {tall ? (
                <TilePills people={c.contactCount} places={c.locationCount} events={c.events} />
              ) : null}
              <span className="flex flex-col">
                <Text as="span" font={tall ? "heading" : "label"} className="text-balance">
                  {cityOf(c)}
                </Text>
                <Text as="span" font="subhead" color="secondary" className="tile-secondary">
                  {countryName(c.country)}
                </Text>
              </span>
            </TileLink>
          );
        })}
      </Shelf>
    </VStack>
  );
}
