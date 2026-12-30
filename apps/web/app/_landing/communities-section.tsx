import { dateAt } from "@ws/practices";
import { ChevronGlyph, Lede, NavLink, Text, VStack } from "@ws/ui";
import {
  communityAreas,
  communityVicinities,
  type PublicCommunity,
  publishedCommunities,
  publishedOnline,
} from "../../lib/communities";
import { areaOrder, areaTitle } from "../../lib/communities/areas";
import { cityOf, placeOf } from "../../lib/communities/labels";
import { together } from "../../lib/communities/order";
import {
  bySoonest,
  countryName,
  listed,
  scheduleWords,
  startWords,
  sunPlaceOf,
} from "../../lib/communities/time";
import { vicinityWhere } from "../../lib/communities/vicinities";
import { graticule, onMap, WORLD } from "../../lib/communities/world";
import { WORLD_LAND } from "../../lib/communities/world-land.gen";
import { CommunitiesMap, type HomePlace, type HomeVicinity } from "./communities-map";
import "./communities-section.css";

/** When a community next gathers: its day, then every start, in words, and the instant itself. */
function meets(c: PublicCommunity, now: Date): HomePlace["meets"] {
  const [soonest] = bySoonest(c.meetups, c.time_zone, now, sunPlaceOf(c));
  const first = soonest?.group[0];
  if (!first) return null;
  const today = c.time_zone ? dateAt(now, c.time_zone) : now.toISOString().slice(0, 10);
  return {
    when: `${scheduleWords(first, today)}, ${listed(soonest.group.map(startWords))}`,
    starts: soonest.next?.starts.getTime() ?? Number.MAX_SAFE_INTEGER,
  };
}

/** Where a community stands on the map, to a tenth of a cell. */
function at(c: PublicCommunity): HomePlace["at"] {
  if (c.latitude === null || c.longitude === null) return null;
  const { x, y } = onMap(c.latitude, c.longitude);
  return x < 0 || y < 0 || x > WORLD.width || y > WORLD.height
    ? null
    : { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Communities on the home page: the name, the way to all of them, how many there are and where,
 * then the places as points of light over the world (`CommunitiesMap`). A read that fails leaves the
 * heading and the way to the page.
 */
export async function CommunitiesSection() {
  const [all, online, rows, shared] = await Promise.all([
    publishedCommunities().catch(() => []),
    publishedOnline().catch(() => []),
    communityAreas().catch(() => []),
    communityVicinities().catch(() => []),
  ]);
  const now = new Date();
  const countries = new Set(all.map((c) => c.country).filter(Boolean)).size;
  const areas = areaOrder(rows)
    .map((area) => ({
      area,
      title: areaTitle(area, rows),
      rows: all
        .filter((c) => c.area === area)
        .sort(together)
        // Only what the map draws and nearness reads crosses to the browser.
        .map(
          (c): HomePlace => ({
            id: c.id,
            area,
            country: c.country,
            latitude: c.latitude,
            longitude: c.longitude,
            city: cityOf(c),
            location: [placeOf(c), countryName(c.country)].filter(Boolean).join(", "),
            description: c.description,
            picture: c.image_url,
            contacts: c.contactCount,
            locations: c.locationCount,
            gatherings: c.meetups.length,
            vicinity: c.vicinity,
            at: at(c),
            meets: meets(c, now),
          }),
        ),
    }))
    .filter((g) => g.rows.length);
  const vicinities = shared.flatMap(({ id, title }): HomeVicinity[] => {
    const members = all.filter((c) => c.vicinity === id).sort(together);
    return members.length ? [{ id, title, where: vicinityWhere(members) }] : [];
  });
  const heading = (
    <VStack spacing="sm" alignment="leading">
      <Text as="h2" id="communities-title" font="hero" className="scroll-mt-hit-lg">
        <NavLink
          href="/communities"
          font="hero"
          color="primary"
          className="inline-flex items-baseline gap-xs rounded-control"
        >
          Communities
          <ChevronGlyph color="secondary" className="heading-chevron shrink-0" aria-hidden />
        </NavLink>
      </Text>
      {all.length ? (
        <Lede>
          {counted(all.length, "community", "communities")}
          {countries ? ` in ${counted(countries, "country", "countries")}` : ""}
        </Lede>
      ) : null}
    </VStack>
  );
  if (!areas.length) return heading;
  return (
    <CommunitiesMap
      areas={areas}
      vicinities={vicinities}
      areaCountries={rows}
      online={online.length > 0}
      heading={heading}
      land={
        <>
          {/* The globe's foot fades before the names beneath it. */}
          <linearGradient id="home-world-foot" x2="0" y2="1">
            <stop offset="0.6" stopColor="white" />
            <stop offset="0.95" stopColor="black" />
          </linearGradient>
          <mask id="home-world-fade" maskUnits="userSpaceOnUse" x="-50%" width="200%">
            <rect x="-50%" width="200%" height="100%" fill="url(#home-world-foot)" />
          </mask>
          <g mask="url(#home-world-fade)">
            <path d={graticule()} className="home-world-lines" />
          </g>
          <path d={WORLD_LAND} className="home-world-land" />
        </>
      }
    />
  );
}
