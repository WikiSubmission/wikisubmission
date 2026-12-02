import type { Online, PublicCommunity } from "./index";
import { cityOf, groupAnchor, PLATFORM, stateOf } from "./labels";
import { placeText } from "./match";
import { countryName } from "./time";

/** A place or a group as the communities' search finds it: its name and where it is. */
export interface CommunityEntry {
  id: string;
  kind: "community" | "group";
  name: string;
  /** Where it is, said after the name: a state and a country, a platform and a city. */
  place: string;
  /** What else it is found by, beyond what the row shows (`placeText`): a country's code. */
  words?: string;
  href: string;
}

/**
 * What the communities' search looks through, read on the server for its pages: every published
 * place by its city, state and country, opening its page, and every group online by its name,
 * platform and the city of its community, opening its row on the groups' page.
 */
export function communityEntries(places: PublicCommunity[], online: Online[]): CommunityEntry[] {
  return [
    ...places.map((c) => ({
      id: c.id,
      kind: "community" as const,
      name: cityOf(c),
      place: [stateOf(c), countryName(c.country)].filter(Boolean).join(", "),
      words: placeText(c),
      href: `/communities/${c.id}`,
    })),
    ...online.map((g) => {
      const c = places.find((p) => p.id === g.community_id);
      return {
        id: g.id,
        kind: "group" as const,
        name: g.name,
        place: [PLATFORM[g.platform] ?? g.platform, c ? cityOf(c) : ""].filter(Boolean).join(", "),
        href: `/communities/online#${groupAnchor(g.id)}`,
      };
    }),
  ];
}
