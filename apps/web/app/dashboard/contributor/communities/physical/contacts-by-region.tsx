import "server-only";

import { communityAreas } from "../../../../../lib/communities";
import { areaOrder, areaTitle } from "../../../../../lib/communities/areas";
import { shortName } from "../../../../../lib/names";
import { contactHref } from "../links";
import { contactsEverywhere } from "../reads";
import { byRegion, CommunityNames } from "./represents";
import { SearchableGroups } from "./searchable-groups";

/** Contacts across the communities, grouped by area and searchable by name or reach. */
export async function ContactsByRegion() {
  const [rows, areas] = await Promise.all([contactsEverywhere(), communityAreas()]);
  const groups = byRegion(rows, areaOrder(areas)).map((g) => ({
    id: g.area || "elsewhere",
    title: areaTitle(g.area, areas),
    rows: g.rows.map((t) => {
      const first = t.here[0];
      const reach = [t.phone, t.email, t.instagram, t.discord].filter(Boolean).join(", ");
      return {
        id: t.id,
        ...(first ? { href: contactHref(first.id, t.id) } : {}),
        search: `${t.name} ${reach} ${t.here.map((c) => c.name).join(" ")}`,
        cells: {
          name: shortName(t.name),
          reach,
          communities: <CommunityNames communities={t.here} />,
        },
      };
    }),
  }));
  return (
    <SearchableGroups
      label="Contacts"
      empty="No one to reach yet"
      groups={groups}
      columns={[
        { key: "name", header: "Name" },
        { key: "reach", header: "Reach", size: "flex", wide: true },
        { key: "communities", header: "Communities", size: "flex" },
      ]}
    />
  );
}
