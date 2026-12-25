"use client";

import { NavLink, Rail, Text, VStack } from "@ws/ui";
import { type CSSProperties, type ReactNode, useState } from "react";
import { YOUR_COMMUNITY } from "../../content/communities";
import {
  type AreaGroup,
  countryNear,
  homePlaces,
  nearIds,
  type Placed,
} from "../../lib/communities/near";
import { useHere } from "../../lib/communities/use-here";
import { useViewpoint } from "../../lib/communities/use-viewpoint";
import { type ListedPlace, listedPlaces, vicinityHref } from "../../lib/communities/vicinities";
import { WORLD } from "../../lib/communities/world";

/** A community as the home page's map holds it, its words and its place settled on the server. */
export interface HomePlace extends Placed {
  city: string;
  vicinity: string | null;
  /** Where it stands on the map, in its cells; null where it keeps no coordinates. */
  at: { x: number; y: number } | null;
  /** When it next gathers, in words and as an instant, where it lists a gathering. */
  meets: { when: string; starts: number } | null;
}

/** A vicinity by its name, with the places it holds in a line. */
export interface HomeVicinity {
  id: string;
  title: string;
  where: string;
}

interface HomeArea extends AreaGroup<HomePlace> {
  title: string;
}

/** A name on the map: a vicinity with every community it holds, or a community by itself. */
interface Name {
  id: string;
  title: string;
  href: string;
  /** A vicinity's places, in a line. */
  where: string | null;
  members: HomePlace[];
}

/** A vicinity of one place so far opens that place itself, as its tile in the directory does. */
function nameOf(p: ListedPlace<HomePlace, HomeVicinity>): Name {
  if (p.kind === "community") {
    const { id, city } = p.community;
    return { id, title: city, href: `/communities/${id}`, where: null, members: [p.community] };
  }
  const { vicinity, members } = p;
  const [only] = members.length === 1 ? members : [];
  return {
    id: vicinity.id,
    title: vicinity.title,
    href: only ? `/communities/${only.id}` : vicinityHref(vicinity.id),
    where: vicinity.where,
    members,
  };
}

/** A community's side on the map, in its cells: a house with one window, as the town is drawn. */
const HOUSE = 1.9;

/** The lines from a name down to its houses: to the first, then on to each it shares it with. */
function leaders(from: number, members: readonly HomePlace[]) {
  const [first, ...rest] = members.flatMap((c) => c.at ?? []);
  if (!first) return "";
  return `M${first.x} ${from}V${first.y}${rest.map((r) => `M${first.x} ${first.y}L${r.x} ${r.y}`).join("")}`;
}

/**
 * The communities as a town over the world: the areas, the map, and the chosen area's places by
 * name beneath it. The communities that share a vicinity go by its one name, there and on the
 * map, each still a house where it stands. The area opens on the reader's own; its windows light
 * and the rest wait, and one name stands over it: the one pointed at in the names or on the map,
 * else the reader's own or the nearest.
 */
export function CommunitiesMap({
  areas,
  vicinities,
  areaCountries,
  heading,
  land,
}: {
  areas: HomeArea[];
  vicinities: readonly HomeVicinity[];
  areaCountries: ReadonlyArray<{ id: string; countries: readonly string[] }>;
  heading: ReactNode;
  /** The world beneath the houses, drawn on the server. */
  land: ReactNode;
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
  const [chosen, setChosen] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  // The community or the vicinity under the pointer or the focus.
  const [pointed, setPointed] = useState<string | null>(null);
  const names = new Map(
    areas.map((g) => [
      g.area,
      listedPlaces(
        places.filter((c) => c.area === g.area),
        vicinities,
      ).map(nameOf),
    ]),
  );
  const active = chosen ?? places[0]?.area ?? areas[0]?.area ?? "";
  const under = [...names.values()]
    .flat()
    .find((n) => n.id === pointed || n.members.some((c) => c.id === pointed));
  const shining = under?.members[0]?.area ?? hovered ?? active;
  const named = under ?? names.get(shining)?.[0];
  const stands = named?.members.find((c) => c.at)?.at;
  // A name stands over its whole area, so it covers none of the houses beside its own.
  const top =
    Math.min(...places.flatMap((c) => (c.area === shining && c.at ? c.at.y : []))) - 2 * HOUSE;
  const soonest = named?.members
    .flatMap((c) => c.meets ?? [])
    .sort((a, b) => a.starts - b.starts)[0];
  const note = named?.members.some((c) => c.id === own)
    ? YOUR_COMMUNITY.title
    : (soonest?.when ??
      (named && nearIds(named.members, here).length ? YOUR_COMMUNITY.near : null));
  return (
    <div className="home-world">
      <div>{heading}</div>
      <Rail role="group" className="home-world-areas" aria-label="Areas">
        {areas.map((g) => (
          <NavLink
            key={g.area}
            as="button"
            type="button"
            font="heading"
            color={g.area === active ? "accent" : "secondary"}
            aria-pressed={g.area === active}
            className="inline-flex shrink-0 items-baseline gap-xs whitespace-nowrap rounded-control font-light"
            onClick={() => setChosen(g.area)}
            onPointerEnter={() => setHovered(g.area)}
            onPointerLeave={() => setHovered(null)}
          >
            {g.title}
            <Text as="span" font="subhead" color="tertiary" className="tabular-nums">
              {g.rows.length}
            </Text>
          </NavLink>
        ))}
      </Rail>
      <VStack spacing="md" className="home-world-map min-w-0">
        <div className="relative" aria-hidden>
          <div className="home-world-stand">
            {named && stands ? (
              <span
                className="home-world-name bar-float rounded-control px-sm py-xs"
                style={
                  {
                    "--x": `${(stands.x / WORLD.width) * 100}%`,
                    "--y": `${(top / WORLD.height) * 100}%`,
                  } as CSSProperties
                }
              >
                <Text as="span" font="label" className="block">
                  {named.title}
                </Text>
                {[named.where, note].map((line) =>
                  line ? (
                    <Text key={line} as="span" font="caption" color="secondary" className="block">
                      {line}
                    </Text>
                  ) : null,
                )}
              </span>
            ) : null}
          </div>
          <svg viewBox={`0 0 ${WORLD.width} ${WORLD.height}`} className="home-world-drawing">
            <title>Communities around the world</title>
            <defs>
              <radialGradient id="home-world-glow">
                <stop offset="0" className="home-world-glow-in" />
                <stop offset="1" className="home-world-glow-out" />
              </radialGradient>
            </defs>
            {land}
            {named && stands ? (
              <>
                {/* On a phone the name stands above the map, so its line comes from the map's head. */}
                <path
                  d={`M${stands.x} 0V${top}`}
                  className="home-world-leader home-world-leader-rest"
                />
                <path d={leaders(top, named.members)} className="home-world-leader" />
              </>
            ) : null}
            {places.map((c) =>
              c.at ? (
                // biome-ignore lint/a11y/noStaticElementInteractions: the names beneath are the way in; a house only answers the pointer
                <g
                  key={c.id}
                  className="home-world-light"
                  data-shining={c.area === shining || undefined}
                  onPointerEnter={() => setPointed(c.id)}
                  onPointerLeave={() => setPointed(null)}
                  onClick={() => setChosen(c.area)}
                >
                  <circle cx={c.at.x} cy={c.at.y} r="4" fill="url(#home-world-glow)" />
                  <rect
                    x={c.at.x - HOUSE / 2}
                    y={c.at.y - HOUSE / 2}
                    width={HOUSE}
                    height={HOUSE}
                    rx={HOUSE / 4}
                    className="home-world-house"
                  />
                  <rect
                    x={c.at.x - HOUSE / 4}
                    y={c.at.y - HOUSE / 4}
                    width={HOUSE / 2}
                    height={HOUSE / 2}
                    rx={HOUSE / 8}
                    className="home-world-window"
                  />
                </g>
              ) : null,
            )}
          </svg>
        </div>
        <div className="grid">
          {/* Every area's names share one cell, so the page beneath stays put as one is chosen. */}
          {areas.map((g) => (
            <ul
              key={g.area}
              aria-label={g.title}
              className={`home-world-names ${g.area === active ? "" : "invisible"}`}
            >
              {names.get(g.area)?.map((n) => (
                <li key={n.id}>
                  <NavLink
                    href={n.href}
                    font="body"
                    {...(n.where ? { "aria-description": n.where } : {})}
                    onPointerEnter={() => setPointed(n.id)}
                    onPointerLeave={() => setPointed(null)}
                    onFocus={() => setPointed(n.id)}
                    onBlur={() => setPointed(null)}
                  >
                    {n.title}
                  </NavLink>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </VStack>
    </div>
  );
}
