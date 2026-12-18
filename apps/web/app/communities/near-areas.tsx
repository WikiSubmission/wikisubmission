"use client";

import { Band, type GeometryTone, VStack } from "@ws/ui";
import { useState } from "react";
import { AreaSentence, FoldTitle } from "../../components/communities/fold-title";
import type { PublicCommunity, Vicinity } from "../../lib/communities";
import { areaHref } from "../../lib/communities/areas";
import {
  byNearness,
  countryNear,
  distance,
  type Here,
  nearFirst,
  nearIds,
  ownFirst,
} from "../../lib/communities/near";
import { usePlaceView } from "../../lib/communities/place-view";
import { countryName } from "../../lib/communities/time";
import { useHere } from "../../lib/communities/use-here";
import { listedPlaces, recentlyListed } from "../../lib/communities/vicinities";
import { CountryShelf } from "./country-shelf";

/**
 * An area as the page lists it: its id, its title, its tone, its places kept together, and whether
 * it is one country's own (`areaIsCountry`).
 */
export interface AreaShelves {
  area: string;
  title: string;
  tone: GeometryTone;
  rows: PublicCommunity[];
  country: boolean;
}

/**
 * The countries of an area, each with its places: the country holding the reader's own community
 * first, then the one holding the place nearest the reader's city, the rest by the country's
 * name; within each the reader's own community first (`ownFirst`), then those within a drive of
 * it, nearest first, the rest kept together as the area keeps them.
 */
function byCountry(
  rows: PublicCommunity[],
  here: Here | null,
  own: string | null,
  country: string | null,
) {
  const groups = new Map<string, PublicCommunity[]>();
  for (const c of rows) groups.set(c.country, [...(groups.get(c.country) ?? []), c]);
  const nearest = (list: PublicCommunity[]) =>
    Math.min(Number.POSITIVE_INFINITY, ...list.map((c) => distance(c, here)));
  const holds = (list: PublicCommunity[]) => (list.some((c) => c.id === own) ? 0 : 1);
  return [...groups.entries()]
    .sort(
      ([a, x], [b, y]) =>
        holds(x) - holds(y) ||
        (nearest(x) === nearest(y) ? 0 : nearest(x) < nearest(y) ? -1 : 1) ||
        countryName(a).localeCompare(countryName(b)),
    )
    .map(([code, list]) => [code, ownFirst(nearFirst(list, here, { country }), own)] as const);
}

/**
 * The places, an area at a time, ordered for the reader as the app's list orders them
 * (`Community.byNearness`): the area holding their community first, then by how near each stands
 * to the city they keep, then the area holding their country, then the areas' own order. Within a
 * country's own area a row a country, titled only where the area holds another beside it; an area
 * of many (Europe) is one row with no title, a country's places together in it, and each card
 * says its country in place of its state. The places within a drive of
 * the city lead it with the Nearby pill. Each area's title folds its places away and opens them
 * again under the accent chevron at its end, as the app's region headings do. Every area starts
 * open, so a reader sees every place without a tap. Listed (`usePlaceView`), each row of cards is
 * a panel of rows instead, in the same order.
 */
export function NearAreas({
  areas,
  here: kept,
  signedIn,
  own,
  country,
  vicinities,
}: {
  areas: AreaShelves[];
  here: Here | null;
  signedIn: boolean;
  own: string | null;
  country: string;
  vicinities: readonly Vicinity[];
}) {
  const here = useHere(kept, signedIn);
  // Cards or rows, as the Communities bar sets it.
  const [view] = usePlaceView();
  const list = view === "list";
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const all = areas.flatMap((a) => a.rows);
  const near = new Set(nearIds(all, here));
  const viewpoint = { here, own, country: countryNear(all, here, country) };
  const ordered = byNearness(areas, viewpoint);
  const fold = (area: string) =>
    setFolded((was) => {
      const next = new Set(was);
      if (!next.delete(area)) next.add(area);
      return next;
    });
  const regions = ordered.map((g, index) => {
    const open = !folded.has(g.area);
    const id = `area-${g.area || "elsewhere"}`;
    const countries = byCountry(g.rows, here, own, viewpoint.country);
    // In the order the shelves show them, so the sentence names the places a reader meets first.
    const shown = countries.flatMap(([, rows]) => rows);
    return (
      // Each area a stripe of the page, alternating; the rows a small step under the title, close
      // as the app's regions keep theirs.
      <Band key={g.area || "elsewhere"} index={index + 1}>
        <VStack as="section" spacing="sm" aria-labelledby={`${id}-title`}>
          <FoldTitle
            id={`${id}-title`}
            controls={id}
            open={open}
            onToggle={() => fold(g.area)}
            summary={
              <AreaSentence
                communities={shown}
                country={g.country}
                {...(g.area ? { href: areaHref(g.area) } : {})}
              />
            }
          >
            {g.title}
          </FoldTitle>
          <VStack id={id} spacing="lg" hidden={!open}>
            {g.country ? (
              countries.map(([country, rows]) => (
                <CountryShelf
                  key={country || "none"}
                  name={countryName(country) || "Elsewhere"}
                  places={listedPlaces(rows, vicinities)}
                  tone={g.tone}
                  titled={countries.length > 1}
                  near={near}
                  own={own}
                  list={list}
                />
              ))
            ) : (
              // An area of many countries is one row, a country's places kept together in it.
              <CountryShelf
                name={g.title}
                places={listedPlaces(shown, vicinities)}
                tone={g.tone}
                titled={false}
                named
                near={near}
                own={own}
                list={list}
              />
            )}
          </VStack>
        </VStack>
      </Band>
    );
  });

  const recent = "Recently listed";
  const open = !folded.has("recently-listed");
  return (
    <>
      <Band index={0}>
        <VStack as="section" spacing="sm" aria-labelledby="recently-listed-title">
          <FoldTitle
            id="recently-listed-title"
            controls="recently-listed"
            open={open}
            onToggle={() => fold("recently-listed")}
          >
            {recent}
          </FoldTitle>
          <div id="recently-listed" hidden={!open}>
            <CountryShelf
              name={recent}
              places={recentlyListed(all, vicinities)}
              tone="indigo"
              titled={false}
              named
              near={near}
              own={own}
              list={list}
            />
          </div>
        </VStack>
      </Band>
      {regions}
    </>
  );
}
