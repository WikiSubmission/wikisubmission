import { dateAt } from "@ws/practices";
import { ChevronGlyph, Lede, NavLink, Text, TextLink, VStack } from "@ws/ui";
import {
  communityAreas,
  type PublicCommunity,
  publishedCommunities,
  publishedOnline,
} from "../../lib/communities";
import { areaIsCountry, areaOrder, areaTitle } from "../../lib/communities/areas";
import { cityOf, stateOf } from "../../lib/communities/labels";
import { together } from "../../lib/communities/order";
import {
  bySoonest,
  countryName,
  gatheringName,
  listed,
  scheduleWords,
  startWords,
  sunPlaceOf,
} from "../../lib/communities/time";
import { CommunitiesNear, type HomePlace } from "./communities-near";
import "./communities-section.css";

/** The gathering a community holds next, in words: its name, then its day and every start. */
function meets(c: PublicCommunity, now: Date): HomePlace["meets"] {
  const [soonest] = bySoonest(c.meetups, c.time_zone, now, sunPlaceOf(c));
  const first = soonest?.group[0];
  if (!first) return null;
  const today = c.time_zone ? dateAt(now, c.time_zone) : now.toISOString().slice(0, 10);
  return {
    name: gatheringName(first, first.kindTitle),
    when: `${scheduleWords(first, today)}, ${listed(soonest.group.map(startWords))}`,
  };
}

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Communities on the home page: the name, the way to all of them, how many there are and where,
 * then the places by nearness (`CommunitiesNear`). A read that fails leaves the heading and the
 * way to the page.
 */
export async function CommunitiesSection() {
  const [all, online, rows] = await Promise.all([
    publishedCommunities().catch(() => []),
    publishedOnline().catch(() => []),
    communityAreas().catch(() => []),
  ]);
  const now = new Date();
  const countries = new Set(all.map((c) => c.country).filter(Boolean)).size;
  const areas = areaOrder(rows)
    .map((area) => ({
      area,
      title: areaTitle(area, rows),
      country: areaIsCountry(area, rows),
      rows: all
        .filter((c) => c.area === area)
        .sort(together)
        // Only what a card draws and nearness reads crosses to the browser.
        .map(
          (c): HomePlace => ({
            id: c.id,
            area,
            country: c.country,
            latitude: c.latitude,
            longitude: c.longitude,
            city: cityOf(c),
            state: stateOf(c),
            nation: countryName(c.country),
            picture: c.image_url,
            meets: meets(c, now),
          }),
        ),
    }))
    .filter((g) => g.rows.length);
  const groups = online.length ? (
    <TextLink href="/communities/online" font="heading" className="font-light">
      {counted(online.length, "group", "groups")} online
    </TextLink>
  ) : null;
  return (
    <VStack spacing="md">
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
            {groups ? <>, and {groups}</> : null}
          </Lede>
        ) : groups ? (
          <Lede>{groups}</Lede>
        ) : null}
      </VStack>
      {areas.length ? <CommunitiesNear areas={areas} areaCountries={rows} /> : null}
    </VStack>
  );
}
