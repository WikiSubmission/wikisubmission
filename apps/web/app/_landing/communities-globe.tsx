import { ChevronGlyph, HStack, NavLink, Text, VStack } from "@ws/ui";
import { communityAreas, publishedCommunities, publishedOnline } from "../../lib/communities";
import { areaOrder, areaTitle } from "../../lib/communities/areas";
import { together } from "../../lib/communities/order";
import { CommunitiesNear } from "./communities-near";
import "./communities-globe.css";

/** Keep the directory link even when its listings are unavailable. */
export async function CommunitiesGlobe() {
  const [all, online, rows] = await Promise.all([
    publishedCommunities().catch(() => []),
    publishedOnline().catch(() => []),
    communityAreas().catch(() => []),
  ]);
  const countries = new Set(all.map((c) => c.country).filter(Boolean)).size;
  const areas = areaOrder(rows)
    .map((area) => ({
      area,
      title: areaTitle(area, rows),
      rows: all
        .filter((c) => c.area === area)
        .sort(together)
        .map(
          ({
            id,
            name,
            locality,
            country,
            latitude,
            longitude,
            image_url,
            contactCount,
            locationCount,
            meetups,
          }) => ({
            id,
            name,
            locality,
            country,
            latitude,
            longitude,
            image_url,
            contactCount,
            locationCount,
            events: meetups.length,
            area,
          }),
        ),
    }))
    .filter((g) => g.rows.length);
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
        <HStack spacing="md" wrap alignment="center">
          {all.length ? (
            <Text font="heading" color="secondary" weight="light">
              {all.length} {all.length === 1 ? "community" : "communities"}
              {countries ? ` in ${countries} ${countries === 1 ? "country" : "countries"}` : ""}
            </Text>
          ) : null}
          {online.length ? (
            <NavLink
              href="/communities/online"
              font="body"
              className="inline-flex items-baseline gap-xs rounded-control"
            >
              {online.length} online {online.length === 1 ? "group" : "groups"}
              <ChevronGlyph className="heading-chevron" aria-hidden />
            </NavLink>
          ) : null}
        </HStack>
      </VStack>
      {areas.length ? <CommunitiesNear areas={areas} areaCountries={rows} /> : null}
    </VStack>
  );
}
