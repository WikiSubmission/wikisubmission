import "server-only";

import { communityAreas } from "../../../../../lib/communities";
import { addressLines, locationName } from "../../../../../lib/communities/address";
import { areaOrder, areaTitle } from "../../../../../lib/communities/areas";
import { locationHref } from "../links";
import { locationsEverywhere } from "../reads";
import { byRegion, CommunityNames } from "./represents";
import { SearchableGroups } from "./searchable-groups";

/** Locations across the communities, grouped by area and searchable by place. */
export async function AddressesByRegion() {
  const [rows, areas] = await Promise.all([locationsEverywhere(), communityAreas()]);
  const groups = byRegion(rows, areaOrder(areas)).map((g) => ({
    id: g.area || "elsewhere",
    title: areaTitle(g.area, areas),
    rows: g.rows.map((location) => {
      const first = location.here[0];
      const name = locationName(location) || "Not placed";
      const address = addressLines(location.address).slice(1).join(", ");
      return {
        id: location.id,
        ...(first ? { href: locationHref(first.id, location.id) } : {}),
        search: `${name} ${address} ${location.here.map((c) => c.name).join(" ")}`,
        cells: { name, address, communities: <CommunityNames communities={location.here} /> },
      };
    }),
  }));
  return (
    <SearchableGroups
      label="Locations"
      empty="No locations yet."
      groups={groups}
      columns={[
        { key: "name", header: "Location" },
        { key: "address", header: "Address", size: "flex", wide: true },
        { key: "communities", header: "Communities", size: "flex" },
      ]}
    />
  );
}
