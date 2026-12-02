import { ChevronGlyph, NavLink, Text, VStack } from "@ws/ui";
import { OnlineList } from "../../components/communities/online-list";
import { COMMUNITIES_LINE } from "../../content/communities";
import {
  communityAreas,
  communityVicinities,
  publishedCommunities,
  publishedOnline,
} from "../../lib/communities";
import { areaOrder, areaTitle } from "../../lib/communities/areas";
import { cityOf } from "../../lib/communities/labels";
import { areaTone, together } from "../../lib/communities/order";
import { communityEntries } from "../../lib/communities/search-entries";
import { communityViewer, requestCountry, requestHere } from "../../lib/communities/viewer";
import { CommunitiesNear } from "./communities-near";

/**
 * Communities, as the app's Explore sets them: the name with a chevron, the way to all of them,
 * and a line under it as the other sections have, then the places by nearness or the groups online (`CommunitiesNear`). A read that fails leaves
 * the heading and the way to the page.
 */
export async function CommunitiesGlobe() {
  const [all, online, rows, viewer, country, vicinities, edge] = await Promise.all([
    publishedCommunities().catch(() => []),
    publishedOnline().catch(() => []),
    communityAreas().catch(() => []),
    communityViewer(),
    requestCountry(),
    communityVicinities().catch(() => []),
    requestHere(),
  ]);
  const order = areaOrder(rows);
  const areas = order
    .map((area) => ({
      area,
      title: areaTitle(area, rows),
      tone: areaTone(area, order),
      rows: all.filter((c) => c.area === area).sort(together),
    }))
    .filter((g) => g.rows.length);
  return (
    // A step more room under the heading than the other sections take: the switch below it
    // is a control, and close under the hero it read as part of the title.
    <VStack spacing="md">
      {/* The title and its line, as the other sections' headings set them. */}
      <VStack spacing="xs">
        <Text as="h2" id="communities-title" font="hero">
          <NavLink
            href="/communities"
            font="hero"
            color="primary"
            className="inline-flex items-baseline gap-xs rounded-control"
          >
            Communities
            {/* At the heading's own scale, as the app's section headings draw it. */}
            <ChevronGlyph color="tertiary" className="heading-chevron" aria-hidden />
          </NavLink>
        </Text>
        <Text font="lead" width="status">
          {COMMUNITIES_LINE}
        </Text>
      </VStack>
      {areas.length || online.length ? (
        <CommunitiesNear
          areas={areas}
          vicinities={vicinities}
          areaCountries={rows}
          online={
            online.length ? (
              <OnlineList
                groups={online}
                city={(g) => {
                  const c = all.find((p) => p.id === g.community_id);
                  return c ? cityOf(c) : undefined;
                }}
              />
            ) : null
          }
          entries={communityEntries(all, online)}
          here={viewer?.here ?? edge}
          signedIn={!!viewer}
          own={viewer?.community ?? null}
          country={country}
        />
      ) : null}
    </VStack>
  );
}
