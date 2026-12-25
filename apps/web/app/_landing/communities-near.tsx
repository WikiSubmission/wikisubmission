"use client";

import {
  Artwork,
  CardLink,
  CardTitle,
  Chip,
  ChipGroup,
  Shelf,
  Text,
  Thumb,
  TileLink,
  VStack,
} from "@ws/ui";
import { useState } from "react";
import { TileMark } from "../../components/communities/tile-pills";
import {
  type AreaGroup,
  countryNear,
  homePlaces,
  nearIds,
  type Placed,
} from "../../lib/communities/near";
import { useHere } from "../../lib/communities/use-here";
import { useViewpoint } from "../../lib/communities/use-viewpoint";

/** A community as the home page draws it, its words settled on the server. */
export interface HomePlace extends Placed {
  city: string;
  /** Its state or region, empty where that only names the city again. */
  state: string;
  /** Its country's name. */
  nation: string;
  picture: string | null;
  /** The gathering it holds next, where it lists one. */
  meets: { name: string; when: string } | null;
}

interface HomeArea extends AreaGroup<HomePlace> {
  title: string;
  /** Whether it is one country's own (`areaIsCountry`), whose places say their state. */
  country: boolean;
}

/** The rows a column holds, as the suras' shelf above has them. */
const ROWS = 3;

/**
 * The places beneath the heading: the areas as chips, then one shelf. The place that leads, the
 * reader's own, else the nearest, stands on its picture and says when it next gathers; the others
 * follow as the suras do, a small picture and two lines. An area chosen shows its places alone,
 * its own first place leading.
 */
export function CommunitiesNear({
  areas,
  areaCountries,
}: {
  areas: HomeArea[];
  areaCountries: ReadonlyArray<{ id: string; countries: readonly string[] }>;
}) {
  const { here: kept, signedIn, own, country } = useViewpoint();
  const here = useHere(kept, signedIn);
  const [area, setArea] = useState<string | null>(null);
  // The shelf the page opens on does not rise; every one chosen after it does.
  const [chosen, setChosen] = useState(false);
  const all = areas.flatMap((g) => g.rows);
  const places = homePlaces(areas, areaCountries, {
    here,
    own,
    country: countryNear(all, here, country),
  });
  const active = areas.find((g) => g.area === area);
  const [lead, ...rest] = active ? places.filter((c) => c.area === active.area) : places;
  if (!lead) return null;
  const where = (c: HomePlace) => (active?.country ? c.state : c.nation);
  const choose = (next: string | null) => {
    if (next === area) return;
    setArea(next);
    setChosen(true);
  };
  return (
    <VStack spacing="sm">
      {areas.length > 1 ? (
        // Raised over the shelf, whose room for a card's ring reaches up over the chips' foot.
        <ChipGroup label="Community areas" scroll className="relative z-raised">
          <Chip selected={!active} onClick={() => choose(null)}>
            All
          </Chip>
          {areas.map((g) => (
            <Chip
              key={g.area}
              count={g.rows.length}
              selected={g === active}
              onClick={() => choose(g.area)}
            >
              {g.title}
            </Chip>
          ))}
        </ChipGroup>
      ) : null}
      <div
        key={active ? active.area : "all-areas"}
        {...(chosen ? { className: "shelf-arrive" } : {})}
      >
        <Shelf
          label={active?.title ?? "Communities"}
          size="large"
          rows={ROWS}
          flow="column"
          cards
          className="home-places place-shelf"
        >
          <TileLink
            key={lead.id}
            href={`/communities/${lead.id}`}
            seed={`community-${lead.id}`}
            plain
            backdrop={lead.picture || undefined}
            soften
            className="home-places-lead flex-col justify-between gap-md"
          >
            <span className="flex flex-col">
              <Text as="span" font="title" className="text-balance hyphens-none">
                {lead.city}
              </Text>
              <Text as="span" font="body" color="secondary" className="tile-secondary font-light">
                {where(lead)}
              </Text>
            </span>
            <span className="flex items-end justify-between gap-sm">
              {lead.meets ? (
                <span className="flex min-w-0 flex-col">
                  <Text as="span" font="label">
                    {lead.meets.name}
                  </Text>
                  <Text as="span" font="subhead" color="secondary" className="tile-secondary">
                    {lead.meets.when}
                  </Text>
                </span>
              ) : (
                <span />
              )}
              <TileMark yours={lead.id === own} near={nearIds([lead], here).length > 0} />
            </span>
          </TileLink>
          {rest.map((c) => (
            <CardLink
              key={c.id}
              href={`/communities/${c.id}`}
              className="flex items-center gap-sm p-sm"
            >
              <Thumb>
                <Artwork
                  src={c.picture || null}
                  seed={`community-${c.id}`}
                  size="fill"
                  glyph={false}
                  className="h-full rounded-none"
                />
              </Thumb>
              <span className="min-w-0 flex-1">
                <CardTitle className="block truncate">{c.city}</CardTitle>
                <Text as="span" font="caption" color="secondary" className="block truncate">
                  {where(c)}
                </Text>
              </span>
            </CardLink>
          ))}
        </Shelf>
      </div>
    </VStack>
  );
}
