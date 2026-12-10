import { communityAreas, communityVicinities, publishedCommunities } from ".";
import { areaHref, areaIsCountry, areaTitle } from "./areas";
import { cityOf } from "./labels";
import { countryName } from "./time";
import { vicinityHref, vicinityMembers } from "./vicinities";

/** One step of the way down to a page: a name, and its page where it has one of its own. */
export interface TrailStep {
  label: string;
  href?: string;
}

const ROOT: TrailStep = { label: "Communities", href: "/communities" };

/**
 * Where each page under Communities stands in the tree, by its address, for the Communities bar:
 * an area beneath Communities; a vicinity beneath its area; a place beneath its area, its country
 * where the area holds many (Europe, then Sweden, which has no page of its own), and its vicinity
 * where it shares one with another place. The last step is the page itself. The views (the places
 * and the groups online) have none: the bar offers the choice between them there.
 */
export async function communityTrails(): Promise<Record<string, TrailStep[]>> {
  const [areas, vicinities, all] = await Promise.all([
    communityAreas(),
    communityVicinities(),
    publishedCommunities(),
  ]);
  const area = (id: string): TrailStep => ({ label: areaTitle(id, areas), href: areaHref(id) });
  const trails: Record<string, TrailStep[]> = {};
  for (const id of new Set(all.map((c) => c.area))) {
    trails[areaHref(id)] = [ROOT, { label: areaTitle(id, areas) }];
  }
  const shared = new Map<string, { title: string; href: string }>();
  for (const v of vicinities) {
    const members = vicinityMembers(v.id, all);
    const first = members[0];
    if (!first) continue;
    shared.set(v.id, { title: v.title, href: vicinityHref(v.id) });
    trails[vicinityHref(v.id)] = [ROOT, area(first.area), { label: v.title }];
  }
  for (const c of all) {
    const country = areaIsCountry(c.area, areas) ? null : countryName(c.country);
    const vicinity = c.vicinity ? shared.get(c.vicinity) : undefined;
    trails[`/communities/${c.id}`] = [
      ROOT,
      area(c.area),
      ...(country ? [{ label: country }] : []),
      ...(vicinity ? [{ label: vicinity.title, href: vicinity.href }] : []),
      { label: cityOf(c) },
    ];
  }
  return trails;
}
