import "server-only";

import { atLeast } from "@ws/db";
import { CheckSeal, Table, VStack } from "@ws/ui";
import { getViewer } from "../../../../../lib/auth/server";
import { communityAreas } from "../../../../../lib/communities";
import { areaOrder, areaTitle } from "../../../../../lib/communities/areas";
import { stateOf } from "../../../../../lib/communities/labels";
import { regionCode } from "../../../../../lib/communities/regions";
import { countryName } from "../../../../../lib/communities/time";
import { communityScope, covers } from "../../../../../lib/dashboard/contributions";
import { viewerGrants, viewerRequests } from "../../../../../lib/dashboard/contributions-server";
import { RequestEdit } from "../../../_frame/request-edit";
import { allVicinities, communities, contactCounts, type Listed } from "../reads";
import { AreaGroups } from "./area-groups";
import type { AreaRow } from "./sorted-area";

/**
 * Every place, grouped by its area of the world in the areas' order, those in none last, and
 * within each by its country's name: the community after its country's flag with its state's
 * code ("Columbus, OH"), or its region in full where it has no code; its state, with its
 * vicinity after it where it is in one ("California (Greater Los Angeles)"); how many gatherings
 * and how many people to reach, None where there is neither, with a neutral filter above
 * the areas for those places (`AreaGroups`); and whether the public page shows it. Within a country the
 * rows keep together by state, and within a state by vicinity, then by name, so California's
 * communities stand side by side and Greater Los Angeles's within them. Access is shown where it
 * is granted: an area the viewer holds carries the check seal after its heading, and one they do
 * not, Request to edit at the heading's end for a contributor (Requested once asked); a
 * community held on its own, as a member keeps one, carries the seal after its name. A developer
 * and above edit everything and see neither. A row opens the community's sheet. A place is added from + Community at the trail's trailing end, from the
 * Physical layout.
 */
export async function CommunityTable() {
  const [rows, counts, areas, vicinities, viewer, grants, requests] = await Promise.all([
    communities(),
    contactCounts(),
    communityAreas(),
    allVicinities(),
    getViewer(),
    viewerGrants(),
    viewerRequests(),
  ]);
  const everything = atLeast(viewer?.role, "developer");
  const contributor = atLeast(viewer?.role, "contributor");
  // An area held whole, by its own grant or one of every area: the seal stands on its heading.
  const holds = (area: string) => !everything && covers(grants, "communities", area);
  const asked = (area: string) =>
    requests.some((r) => r.concern === "communities" && (r.scope === area || r.scope === ""));
  // A community held on its own where its area is not: the seal stands on its row.
  const kept = new Set(
    everything
      ? []
      : rows
          .filter(
            (c) =>
              !holds(c.area) &&
              grants.some((g) => g.concern === "communities" && g.scope === communityScope(c.id)),
          )
          .map((c) => c.id),
  );
  const groups = areaOrder(areas)
    .map((area) => ({ area, rows: rows.filter((c) => c.area === area) }))
    .filter((g) => g.rows.length);
  if (!groups.length)
    return (
      <VStack spacing="xs" alignment="leading">
        <Table
          label="Communities"
          columns={[{ key: "name", header: "Community" }]}
          empty="No communities yet"
        />
      </VStack>
    );
  const vicinityOf = (c: Listed) => vicinities.find((v) => v.id === c.vicinity)?.title ?? "";
  return (
    <AreaGroups
      groups={groups.map((g) => ({
        id: g.area || "elsewhere",
        title: areaTitle(g.area, areas),
        mark: holds(g.area) ? <CheckSeal label="You can edit this area" /> : null,
        aside:
          g.area && contributor && !everything && !holds(g.area) ? (
            <RequestEdit
              concern="communities"
              scope={g.area}
              what={`the communities of ${areaTitle(g.area, areas)}`}
              asked={asked(g.area)}
            />
          ) : null,
        rows: areaRows(g.rows, counts, vicinityOf, kept, everything || holds(g.area)),
      }))}
    />
  );
}

/** One area's communities as its table takes them, in the order the public page keeps. */
function areaRows(
  rows: Listed[],
  counts: Record<string, number>,
  vicinityOf: (c: Listed) => string,
  kept: ReadonlySet<string>,
  areaHeld: boolean,
): AreaRow[] {
  // The order the public page keeps: by country, then the dragged order, then state and name.
  const sorted = [...rows].sort(
    (a, b) =>
      countryName(a.country).localeCompare(countryName(b.country)) ||
      a.position - b.position ||
      a.region.localeCompare(b.region) ||
      a.name.localeCompare(b.name),
  );
  return sorted.map((c) => {
    // The state's code after the city, or the region in full where it has none; nothing
    // where the region only names the city again.
    const after = regionCode(c.country, c.region) || stateOf(c);
    const vicinity = vicinityOf(c);
    // The state itself, even where it shares the city's name (New York).
    const state = c.region || countryName(c.country);
    return {
      id: c.id,
      country: c.country,
      countryName: countryName(c.country),
      label: after ? `${c.name}, ${after}` : c.name,
      held: areaHeld || kept.has(c.id),
      place: state ? (vicinity ? `${state} (${vicinity})` : state) : "Not placed",
      gatherings: c.community_meetups.length,
      contacts: counts[c.id] ?? 0,
      published: c.published,
    };
  });
}
