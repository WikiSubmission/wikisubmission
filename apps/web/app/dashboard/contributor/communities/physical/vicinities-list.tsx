import "server-only";

import { vicinitySheetHref } from "../links";
import { allVicinities, communities } from "../reads";
import { CommunityNames } from "./represents";
import { SearchableGroups } from "./searchable-groups";

/** The wider places communities share, searchable by name or community. */
export async function VicinitiesList() {
  const [vicinities, places] = await Promise.all([allVicinities(), communities()]);
  const rows = vicinities.map((v) => {
    const members = places.filter((c) => c.vicinity === v.id);
    const borrowed = members.find((c) => c.image_url);
    const communities = members.map((c) => ({
      id: c.id,
      name: c.locality || c.name,
      country: c.country,
      area: c.area,
    }));
    return {
      id: v.id,
      href: vicinitySheetHref(v.id),
      search: `${v.title} ${communities.map((c) => c.name).join(" ")}`,
      cells: {
        name: v.title,
        communities: <CommunityNames communities={communities} />,
        picture: v.image_url
          ? "Its own"
          : borrowed
            ? `From ${borrowed.locality || borrowed.name}`
            : "None",
      },
    };
  });
  return (
    <SearchableGroups
      label="Vicinities"
      empty="No vicinity yet. A community's sheet makes one from the name typed there."
      grouped={false}
      groups={[{ id: "vicinities", title: "", rows }]}
      columns={[
        { key: "name", header: "Name" },
        { key: "communities", header: "Communities", size: "flex" },
        { key: "picture", header: "Picture", size: "fit" },
      ]}
    />
  );
}
