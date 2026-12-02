import "server-only";

import { authClient } from "../auth/server";
import { communityAreas } from "../communities";
import { areaOrder, areaTitle } from "../communities/areas";

/**
 * One community as a choice: its id, its name, the area of the world it is in with the area's
 * title, its country, its city and state, and its coordinates, which say how near it stands to
 * the person choosing (`lib/communities/near.ts`). The choices come in the areas' order, those in none last, so a sheet
 * groups them by reading the titles as they come.
 */
export interface CommunityChoice {
  value: string;
  label: string;
  area: string;
  areaTitle: string;
  country: string;
  locality: string;
  region: string;
  latitude: number | null;
  longitude: number | null;
  /** The wider place it is read with, by its name ("Greater Los Angeles"); "" for none. */
  vicinity: string;
}

/** The communities a person may belong to, as choices: None first, then each by area and name. */
export async function communityChoices(): Promise<CommunityChoice[]> {
  const db = await authClient();
  const [{ data, error }, areas, places] = await Promise.all([
    db
      .from("communities")
      .select("id, name, area, country, locality, region, latitude, longitude, vicinity")
      .order("name"),
    communityAreas(),
    db.from("community_vicinities").select("id, title"),
  ]);
  if (error) throw new Error(`communities: ${error.message}`);
  const vicinityTitle = new Map((places.data ?? []).map((v) => [v.id, v.title]));
  const order = areaOrder(areas);
  const rank = (area: string) => {
    const i = order.indexOf(area);
    return i < 0 ? order.length : i;
  };
  return [
    {
      value: "",
      label: "None",
      area: "",
      areaTitle: "",
      country: "",
      locality: "",
      region: "",
      latitude: null,
      longitude: null,
      vicinity: "",
    },
    ...[...data]
      .sort((a, b) => rank(a.area) - rank(b.area))
      .map((c) => ({
        value: c.id,
        label: c.name,
        area: c.area,
        areaTitle: areaTitle(c.area, areas),
        country: c.country,
        locality: c.locality,
        region: c.region,
        latitude: c.latitude,
        longitude: c.longitude,
        vicinity: (c.vicinity && vicinityTitle.get(c.vicinity)) || "",
      })),
  ];
}
