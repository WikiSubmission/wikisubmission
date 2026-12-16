import type { Online, PublicCommunity, Vicinity } from "./index";
import { cityOf, groupAnchor, PLATFORM, stateOf } from "./labels.ts";
import { placeText } from "./match.ts";
import { countryName } from "./time.ts";
import { listedPlaces, vicinityHref, vicinityWhere } from "./vicinities.ts";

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
 * place by its city, state and country, opening its page, every vicinity by the name its card has
 * (San Francisco Bay Area), opening what the card opens, and every group online by its name,
 * platform and the city of its community, opening its row on the groups' page.
 */
export function communityEntries(
  places: PublicCommunity[],
  online: Online[],
  vicinities: Vicinity[],
): CommunityEntry[] {
  return [
    ...listedPlaces(places, vicinities).flatMap((p) => {
      if (p.kind !== "vicinity") return [];
      const only = p.members.length === 1 ? p.members[0] : undefined;
      return {
        id: p.vicinity.id,
        kind: "community" as const,
        name: p.vicinity.title,
        place: vicinityWhere(p.members),
        href: only ? `/communities/${only.id}` : vicinityHref(p.vicinity.id),
      };
    }),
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
