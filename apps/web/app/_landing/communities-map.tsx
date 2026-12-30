"use client";

import {
  ArrowOutGlyph,
  Artwork,
  ButtonLink,
  CalendarGlyph,
  ChevronGlyph,
  List,
  NavLink,
  Rail,
  Row,
  Sheet,
  Text,
  VStack,
} from "@ws/ui";
import {
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { TilePills } from "../../components/communities/tile-pills";
import { YOUR_COMMUNITY } from "../../content/communities";
import { areaHref } from "../../lib/communities/areas";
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
  location: string;
  description: string | null;
  picture: string | null;
  contacts: number;
  locations: number;
  gatherings: number;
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

type Preview = HomeArea | Name;

function CommunitySheet({ preview, onClose }: { preview: Preview | null; onClose: () => void }) {
  const area = preview && "area" in preview ? preview : null;
  const place = preview && "members" in preview ? preview : null;
  const members = area?.rows ?? place?.members ?? [];
  const only = !area && members.length === 1 ? members[0] : null;
  const href = area ? areaHref(area.area) : place?.href;
  return (
    <Sheet
      open={!!preview}
      onClose={onClose}
      title={
        <Text as="span" font="heading">
          {preview?.title}
        </Text>
      }
      note={
        only
          ? [only.city !== place?.title && only.city, only.location].filter(Boolean).join(", ")
          : `${members.length} ${members.length === 1 ? "community" : "communities"}`
      }
      footer={
        href ? (
          <ButtonLink variant="primary" size="large" href={href} className="w-full">
            {only ? "View community" : area ? "View area" : "View vicinity"}
            <ChevronGlyph aria-hidden />
          </ButtonLink>
        ) : null
      }
    >
      {only ? (
        <VStack spacing="md">
          <div className="relative aspect-video overflow-hidden rounded-card">
            <Artwork
              src={only.picture}
              seed={`community-${only.id}`}
              size="fill"
              glyph={false}
              eager
              className="h-full"
            />
            <div className="absolute inset-x-md top-md">
              <TilePills people={only.contacts} places={only.locations} events={only.gatherings} />
            </div>
          </div>
          {only.description ? <Text font="body">{only.description}</Text> : null}
          {only.meets ? (
            <Text font="label" className="flex items-center gap-sm">
              <CalendarGlyph color="secondary" className="shrink-0" aria-hidden />
              {only.meets.when}
            </Text>
          ) : null}
        </VStack>
      ) : (
        <List variant="plain">
          {members.map((c) => (
            <Row
              key={c.id}
              wrap
              artwork={
                <Artwork
                  src={c.picture}
                  seed={`community-${c.id}`}
                  size="fill"
                  glyph={false}
                  className="h-full rounded-none"
                />
              }
              title={c.city}
              href={`/communities/${c.id}`}
              meta={[c.location, c.meets?.when].filter(Boolean).join(" · ")}
              trailing={<ChevronGlyph color="secondary" aria-hidden />}
            />
          ))}
        </List>
      )}
    </Sheet>
  );
}

/** Nearby halos overlap. Use the closest dot, regardless of which halo was drawn last. */
function closestPoint(event: MouseEvent<SVGGElement>, places: HomePlace[]) {
  const svg = event.currentTarget.ownerSVGElement;
  if (!svg) return;
  const bounds = svg.getBoundingClientRect();
  const x = ((event.clientX - bounds.left) / bounds.width) * WORLD.width;
  const y = ((event.clientY - bounds.top) / bounds.height) * WORLD.height;
  let closest: HomePlace | undefined;
  let distance = Infinity;
  for (const place of places) {
    if (!place.at) continue;
    const d = Math.hypot(place.at.x - x, place.at.y - y);
    if (d < distance) {
      closest = place;
      distance = d;
    }
  }
  return closest;
}

/** A community's reach from its middle, in the map's cells: a point, a little over the land's dots. */
const POINT = 0.75;
/** How far over an area's points its name stands, in cells. */
const ABOVE = 3.8;

/** The lines from a name down to its points: to the first, then on to each it shares it with. */
function leaders(from: number, members: readonly HomePlace[]) {
  const [first, ...rest] = members.flatMap((c) => c.at ?? []);
  if (!first) return "";
  return `M${first.x} ${from}V${first.y}${rest.map((r) => `M${first.x} ${first.y}L${r.x} ${r.y}`).join("")}`;
}

/**
 * The communities as points of light over the world: the areas, the map, and the chosen area's
 * places by name beneath it. The communities that share a vicinity go by its one name, there and
 * on the map, each still a point where it stands. The area opens on the reader's own; its points
 * light and the rest wait, and one name stands over it: the one pointed at in the names or on the map.
 * While none is, the map wanders: it opens on the reader's own or the nearest, whose name fades
 * after a while for one elsewhere in the world, or in the area once one is chosen.
 */
export function CommunitiesMap({
  areas,
  vicinities,
  areaCountries,
  online,
  heading,
  land,
}: {
  areas: HomeArea[];
  vicinities: readonly HomeVicinity[];
  areaCountries: ReadonlyArray<{ id: string; countries: readonly string[] }>;
  /** Some groups meet online, on a page of their own. */
  online: boolean;
  heading: ReactNode;
  /** The world beneath the points, drawn on the server. */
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
  const [preview, setPreview] = useState<Preview | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  // The community or the vicinity under the pointer or the focus.
  const [pointed, setPointed] = useState<string | null>(null);
  // Where the map has wandered to, counted so that a name shown again fades in again.
  const [rest, setRest] = useState<{ id: string | null; turn: number }>({ id: null, turn: 0 });
  // The first name fades only once the page answers, or it would go with nothing to follow it.
  const [awake, setAwake] = useState(false);
  useEffect(() => setAwake(true), []);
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
  const all = [...names.values()].flat();
  const under = all.find((n) => n.id === pointed);
  const resting = !under && !hovered;
  const wandered = resting ? all.find((n) => n.id === rest.id) : undefined;
  const shining = (under ?? wandered)?.members[0]?.area ?? hovered ?? active;
  const named = under ?? wandered ?? names.get(shining)?.[0];
  const wander = () => {
    const areaOf = (n: Name) => n.members[0]?.area;
    const next = all.filter(
      (n) =>
        n.id !== named?.id &&
        n.members.some((c) => c.at) &&
        (chosen ? areaOf(n) === chosen : areaOf(n) !== shining),
    );
    const to = next[Math.floor(Math.random() * next.length)];
    setRest(({ turn }) => ({ id: to?.id ?? named?.id ?? null, turn: turn + 1 }));
  };
  // A touch browser can shift the click to a neighboring halo after the finger lifts.
  const released = useRef<Name | undefined>(undefined);
  const pointName = (event: MouseEvent<SVGGElement>) => {
    const closest = closestPoint(event, places);
    return all.find((n) => closest && n.members.includes(closest));
  };
  const show = (selection: Preview) => {
    setPreview(selection);
    setChosen("area" in selection ? selection.area : (selection.members[0]?.area ?? null));
    setRest({ id: null, turn: 0 });
  };
  const visit = resting ? `rest-${rest.turn}` : "held";
  // It stands there from the start, so it has only to leave.
  const fades = awake && resting ? (rest.turn ? "visit" : "leave") : undefined;
  const stands = named?.members.find((c) => c.at)?.at;
  // A name stands over its whole area, so it covers none of the points beside its own.
  const top =
    Math.min(...places.flatMap((c) => (c.area === shining && c.at ? c.at.y : []))) - ABOVE;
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
            aria-haspopup="dialog"
            onClick={() => show(g)}
            onPointerEnter={() => setHovered(g.area)}
            onPointerLeave={() => setHovered(null)}
          >
            {g.title}
            <Text as="span" font="subhead" color="tertiary" className="tabular-nums">
              {g.rows.length}
            </Text>
          </NavLink>
        ))}
        {online ? (
          <div className="shrink-0 border-hairline-2 border-l pl-md lg:border-l-0 lg:border-t lg:pl-0 lg:pt-xs lg:mt-xs">
            <NavLink
              href="/communities/online"
              font="heading"
              color="secondary"
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-control font-light"
            >
              Online groups
              <ArrowOutGlyph color="tertiary" aria-hidden />
            </NavLink>
          </div>
        ) : null}
      </Rail>
      <VStack spacing="md" className="home-world-map min-w-0">
        <div className="relative" aria-hidden>
          <div className="home-world-stand">
            {named && stands ? (
              <span
                key={visit}
                className="home-world-name bar-float rounded-control px-sm py-xs"
                data-resting={fades}
                onAnimationEnd={(e) => {
                  if (e.target === e.currentTarget) wander();
                }}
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
          <svg
            viewBox={`0 0 ${WORLD.width} ${WORLD.height}`}
            className="home-world-drawing"
            data-resting={fades}
          >
            <title>Communities around the world</title>
            <defs>
              <radialGradient id="home-world-glow">
                <stop offset="0" className="home-world-glow-in" />
                <stop offset="1" className="home-world-glow-out" />
              </radialGradient>
            </defs>
            {land}
            {named && stands ? (
              <g key={visit} className="home-world-leaders" data-resting={fades}>
                {/* On a phone the name stands above the map, so its line comes from the map's head. */}
                <path
                  d={`M${stands.x} 0V${top}`}
                  className="home-world-leader home-world-leader-rest"
                />
                <path d={leaders(top, named.members)} className="home-world-leader" />
              </g>
            ) : null}
            {/* The buttons below provide the same choices for keyboard and screen reader users. */}
            {/* biome-ignore lint/a11y/noStaticElementInteractions: pointer shortcut for the place buttons */}
            <g
              onPointerUp={(event) => {
                released.current = pointName(event);
              }}
              onPointerMove={(event) => setPointed(pointName(event)?.id ?? null)}
              onPointerLeave={() => setPointed(null)}
              onClick={(event) => {
                const name = released.current ?? pointName(event);
                released.current = undefined;
                if (name) show(name);
              }}
            >
              {places.map((c) =>
                c.at ? (
                  <g
                    key={c.id}
                    className="home-world-light"
                    data-shining={c.area === shining || undefined}
                  >
                    <circle
                      cx={c.at.x}
                      cy={c.at.y}
                      r="4"
                      fill="url(#home-world-glow)"
                      className="home-world-halo"
                    />
                    <circle cx={c.at.x} cy={c.at.y} r={POINT} className="home-world-point" />
                  </g>
                ) : null,
              )}
            </g>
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
                    as="button"
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => show(n)}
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
      <CommunitySheet preview={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
